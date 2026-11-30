"""
Project Hyperion - Oracle API Endpoints
Phase 3/6 Oracle trigger management, multi-agent pipeline execution, and continuous monitoring.
"""

import asyncio
import time
import logging
from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks, Depends, status
from pydantic import BaseModel, Field
from app.auth import require_admin_key
from app.services.oracle_signer import oracle_signer, OracleSigner
from app.agents import meteorologist_agent, auditor_agent, arbiter_agent
from app.api.ws import manager

logger = logging.getLogger("hyperion.api.oracle")
router = APIRouter()

# Active monitoring jobs tracking: key -> asyncio.Task
monitoring_tasks: Dict[str, asyncio.Task] = {}


class OracleInitializeRequest(BaseModel):
    oracle_sk_hex: Optional[str] = Field(None, description="64-hex char Ed25519 signing seed")
    network: Optional[str] = Field("testnet", description="testnet or mainnet")


class OracleTriggerManualRequest(BaseModel):
    policy_id: str = Field(..., description="Cardano Policy ID (hex or string)")
    location_id: str = Field(..., description="Location identifier")
    wind_speed: float = Field(..., description="Wind speed in m/s", ge=0.0)
    measurement_time: Optional[int] = Field(None, description="POSIX timestamp (ms)")
    nonce: Optional[int] = Field(None, description="Monotonic nonce")


class OracleRunPipelineRequest(BaseModel):
    policy_id: str = Field(..., description="Cardano Policy ID")
    location_id: str = Field(..., description="Location name or identifier")
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    threshold_wind_speed: float = Field(default=25.0, description="Wind speed threshold in m/s (e.g. 25.0)")


class MonitorStartRequest(BaseModel):
    policy_id: str
    location_id: str
    latitude: float
    longitude: float
    threshold_wind_speed: float = 25.0
    interval_seconds: int = Field(default=30, ge=5, le=300)


@router.get("/status")
def get_oracle_status():
    """Retrieve oracle status, public key, and active background monitors."""
    return {
        "status": "ready",
        "oracle_vk": oracle_signer.get_public_key_hex(),
        "active_monitors": list(monitoring_tasks.keys()),
        "agent_swarm": {
            "meteorologist": "online",
            "auditor": "online",
            "arbiter": "online"
        }
    }


@router.post("/initialize", dependencies=[Depends(require_admin_key)])
def initialize_oracle(req: OracleInitializeRequest):
    """Reinitialize or configure oracle signing keys."""
    global oracle_signer
    if req.oracle_sk_hex:
        oracle_signer = OracleSigner(signing_key_hex=req.oracle_sk_hex)
    return {
        "status": "initialized",
        "oracle_vk": oracle_signer.get_public_key_hex(),
        "network": req.network
    }


@router.post("/trigger", dependencies=[Depends(require_admin_key)])
def manual_trigger(req: OracleTriggerManualRequest):
    """
    Manually construct and sign an oracle payload.
    Used for on-chain tests and forced evaluations.
    """
    wind_speed_int = int(req.wind_speed * 100)
    now_ms = req.measurement_time or int(time.time() * 1000)
    nonce = req.nonce if req.nonce is not None else int(time.time())

    sig_hex, _ = oracle_signer.sign(
        policy_id=req.policy_id,
        location_id=req.location_id,
        wind_speed=wind_speed_int,
        timestamp=now_ms,
        nonce=nonce
    )

    return {
        "policy_id": req.policy_id,
        "location_id": req.location_id,
        "wind_speed": wind_speed_int,
        "measurement_time": now_ms,
        "nonce": nonce,
        "signature": sig_hex,
        "oracle_vk": oracle_signer.get_public_key_hex(),
        "status": "signed"
    }


@router.post("/run")
async def run_oracle_swarm(req: OracleRunPipelineRequest):
    """
    Execute full 3-Agent Swarm:
    1. Meteorologist collects real-time meteorological data
    2. Auditor cross-validates against atmospheric limits
    3. Arbiter evaluates threshold and cryptographically signs with Ed25519
    """
    try:
        # Step 1: Ingestion
        obs = await meteorologist_agent.collect_observation(req.latitude, req.longitude)
        
        # Step 2: Validation
        audit = await auditor_agent.audit_observation(obs)
        
        # Step 3: Adjudication & Signing
        threshold_int = int(req.threshold_wind_speed * 100)
        decision = await arbiter_agent.adjudicate(
            policy_id=req.policy_id,
            location_id=req.location_id,
            threshold_wind_speed=threshold_int,
            audit_result=audit,
            observation=obs
        )

        return {
            "status": "success",
            "observation": obs,
            "audit": audit,
            "decision": decision
        }
    except Exception as e:
        logger.error(f"Error in oracle swarm execution: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


async def _monitor_loop(policy_id: str, location_id: str, lat: float, lon: float, threshold_wind: float, interval: int):
    logger.info(f"Started monitoring loop for policy {policy_id} at ({lat}, {lon}) every {interval}s")
    threshold_int = int(threshold_wind * 100)
    while True:
        try:
            obs = await meteorologist_agent.collect_observation(lat, lon)
            audit = await auditor_agent.audit_observation(obs)
            decision = await arbiter_agent.adjudicate(
                policy_id=policy_id,
                location_id=location_id,
                threshold_wind_speed=threshold_int,
                audit_result=audit,
                observation=obs
            )
            if decision.get("trigger"):
                logger.warning(f"🚨 TRIGGER EVENT DETECTED for policy {policy_id}! Wind: {decision['wind_speed']/100} m/s")
                try:
                    await manager.broadcast_dashboard({
                        "type": "ORACLE_TRIGGER",
                        "policy_id": policy_id,
                        "location_id": location_id,
                        "wind_speed_ms": decision.get("wind_speed", 0) / 100,
                        "threshold_ms": threshold_wind,
                        "signature": decision.get("signature")
                    })
                    await manager.broadcast_policy(policy_id, {
                        "type": "ORACLE_TRIGGER",
                        "policy_id": policy_id,
                        "wind_speed_ms": decision.get("wind_speed", 0) / 100,
                        "status": "triggered"
                    })
                except Exception as ws_err:
                    logger.debug(f"WS trigger broadcast error: {ws_err}")
        except asyncio.CancelledError:
            logger.info(f"Monitoring loop for {policy_id} cancelled.")
            break
        except Exception as e:
            logger.error(f"Exception in monitor loop: {e}")
        await asyncio.sleep(interval)


@router.post("/monitor/start", dependencies=[Depends(require_admin_key)])
def start_monitoring(req: MonitorStartRequest):
    """Start continuous background monitoring for a policy."""
    job_key = f"{req.policy_id}_{req.location_id}"
    if job_key in monitoring_tasks and not monitoring_tasks[job_key].done():
        return {"status": "already_running", "job_key": job_key}

    task = asyncio.create_task(
        _monitor_loop(
            policy_id=req.policy_id,
            location_id=req.location_id,
            lat=req.latitude,
            lon=req.longitude,
            threshold_wind=req.threshold_wind_speed,
            interval=req.interval_seconds
        )
    )
    monitoring_tasks[job_key] = task
    return {"status": "monitoring_started", "job_key": job_key, "interval": req.interval_seconds}


@router.post("/monitor/stop", dependencies=[Depends(require_admin_key)])
def stop_monitoring(policy_id: str, location_id: str):
    """Stop continuous background monitoring."""
    job_key = f"{policy_id}_{location_id}"
    task = monitoring_tasks.get(job_key)
    if task and not task.done():
        task.cancel()
        del monitoring_tasks[job_key]
        return {"status": "stopped", "job_key": job_key}
    return {"status": "not_running", "job_key": job_key}
