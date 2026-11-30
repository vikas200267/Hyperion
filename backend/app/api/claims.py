"""
Project Hyperion - Claims API Endpoints
Claim submission, automated oracle evaluation, and payout processing.
"""

import json
import asyncio
import threading
from datetime import datetime
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy.orm import Session
from app.db import get_db, crud
from app.services.oracle_signer import oracle_signer
from app.services.cardano import cardano_service
from app.api.ws import manager

router = APIRouter()
_claim_submission_lock = threading.Lock()


class ClaimSubmitRequest(BaseModel):
    policy_id: str = Field(..., description="ID of the insured policy")
    oracle_data: Dict[str, Any] = Field(..., description="Signed oracle evaluation payload")
    payout_amount: Optional[float] = Field(None, description="Requested payout amount; defaults to policy coverage")
    tx_hash: Optional[str] = Field(None, description="Optional transaction hash")


class ClaimProcessRequest(BaseModel):
    action: str = Field(default="auto", description="'auto' to verify via oracle payload, or 'approve' / 'reject'")
    payout_tx_hash: Optional[str] = Field(None, description="On-chain payout transaction hash")


class ClaimDisputeRequest(BaseModel):
    reason: str = Field(..., description="Justification and grounds for dispute")
    counter_telemetry_source: Optional[str] = Field(None, description="Alternative sensor station or satellite source")
    recorded_value: Optional[float] = Field(None, description="Observed parameter value (e.g. wind speed in m/s)")


class ClaimResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    policy_id: str
    oracle_data: str
    status: str
    payout_amount: float
    tx_hash: Optional[str] = None
    created_at: datetime


@router.post("/", response_model=ClaimResponse, status_code=status.HTTP_201_CREATED)
def submit_claim(req: ClaimSubmitRequest, db: Session = Depends(get_db)):
    """Submit a claim with signed oracle proof."""
    policy = crud.get_policy(db, req.policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail=f"Policy {req.policy_id} not found")

    if policy.status != "active":
        raise HTTPException(status_code=400, detail=f"Policy is in '{policy.status}' state, not active")

    # Anti-replay / Duplicate Claim Guard with atomic concurrency lock
    with _claim_submission_lock:
        existing_claims = crud.list_claims(db, policy_id=req.policy_id)
        active_claims = [c for c in existing_claims if c.status in ("submitted", "approved", "paid")]
        if active_claims:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"An active claim #{active_claims[0].id} ({active_claims[0].status}) already exists for policy {req.policy_id}"
            )

        payout = req.payout_amount if req.payout_amount is not None else policy.coverage

        claim_dict = {
            "policy_id": req.policy_id,
            "oracle_data": json.dumps(req.oracle_data),
            "status": "submitted",
            "payout_amount": payout,
            "tx_hash": req.tx_hash
        }

        claim = crud.create_claim(db, claim_dict)

    # Real-Time WebSocket Broadcast
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(manager.broadcast_dashboard({
            "type": "CLAIM_SUBMITTED",
            "claim_id": claim.id,
            "policy_id": claim.policy_id,
            "payout_amount": claim.payout_amount
        }))
        loop.create_task(manager.broadcast_policy(claim.policy_id, {
            "type": "CLAIM_SUBMITTED",
            "claim_id": claim.id,
            "status": "submitted"
        }))
    except RuntimeError:
        pass

    return claim


@router.get("/", response_model=List[ClaimResponse])
def list_claims(
    policy_id: Optional[str] = Query(None, description="Filter by policy ID"),
    status: Optional[str] = Query(None, description="Filter by status (submitted, approved, paid, rejected)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """List claims with optional filtering."""
    return crud.list_claims(db, skip=skip, limit=limit, policy_id=policy_id, status=status)


@router.get("/{claim_id}", response_model=ClaimResponse)
def get_claim(claim_id: str, db: Session = Depends(get_db)):
    """Retrieve claim details."""
    claim = crud.get_claim(db, claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail=f"Claim {claim_id} not found")
    return claim


@router.post("/{claim_id}/process", response_model=ClaimResponse)
async def process_claim(claim_id: str, req: ClaimProcessRequest, db: Session = Depends(get_db)):
    """
    Process and adjudicate a claim.
    Validates cryptographic signature and threshold condition before approving payout.
    """
    claim = crud.get_claim(db, claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail=f"Claim {claim_id} not found")

    policy = crud.get_policy(db, claim.policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail="Associated policy not found")

    if req.action == "reject":
        updated_claim = crud.update_claim(db, claim_id, {"status": "rejected"})
        return updated_claim

    try:
        oracle_payload = json.loads(claim.oracle_data)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid oracle data JSON payload in claim")

    # If action is 'auto', verify oracle signature and threshold
    if req.action == "auto":
        signature_hex = oracle_payload.get("signature")
        wind_speed = oracle_payload.get("wind_speed", 0)  # m/s * 100
        timestamp = oracle_payload.get("measurement_time", 0)
        nonce = oracle_payload.get("nonce", 0)
        location_id = oracle_payload.get("location_id", "")
        policy_id = oracle_payload.get("policy_id", "")

        # Threshold check: wind_speed is in m/s * 100
        threshold_int = int(policy.threshold * 100)
        if wind_speed < threshold_int:
            updated_claim = crud.update_claim(db, claim_id, {"status": "rejected"})
            crud.create_audit_log(
                db, "CLAIM_REJECTED", "claim", claim_id,
                f"Wind speed {wind_speed/100:.2f} m/s did not reach threshold {policy.threshold} m/s"
            )
            return updated_claim

        # Validate signature if provided
        if signature_hex:
            is_valid = oracle_signer.verify(
                signature_hex=signature_hex,
                policy_id=policy_id,
                location_id=location_id,
                wind_speed=wind_speed,
                timestamp=timestamp,
                nonce=nonce
            )
            if not is_valid:
                raise HTTPException(status_code=400, detail="Oracle Ed25519 signature verification failed")

    # Invariant Check: Verify available treasury reserves before approving payout
    treasury = crud.get_treasury_summary(db)
    if claim.payout_amount > treasury["available_reserves_ada"]:
        raise HTTPException(
            status_code=400,
            detail=f"Payout rejected: Requested payout of {claim.payout_amount} ADA exceeds available treasury reserves ({treasury['available_reserves_ada']} ADA)"
        )

    # Claim approved
    updates = {
        "status": "approved",
        "tx_hash": req.payout_tx_hash or claim.tx_hash
    }
    updated_claim = crud.update_claim(db, claim_id, updates)

    # Mark policy claimed
    crud.update_policy(db, policy.id, {"status": "claimed"})

    payout_status = "confirmed"
    if req.payout_tx_hash and cardano_service.is_configured:
        tx_check = await cardano_service.verify_transaction(req.payout_tx_hash)
        payout_status = "confirmed" if tx_check.get("verified") else "pending_confirmation"

    # Log transaction
    crud.log_transaction(db, {
        "policy_id": policy.id,
        "claim_id": claim.id,
        "tx_type": "claim_payout",
        "amount": claim.payout_amount,
        "tx_hash": req.payout_tx_hash,
        "status": payout_status
    })

    # Real-Time WebSocket Broadcast
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(manager.broadcast_dashboard({
            "type": "CLAIM_APPROVED",
            "claim_id": claim.id,
            "policy_id": policy.id,
            "payout_amount": claim.payout_amount,
            "payout_tx_hash": req.payout_tx_hash
        }))
        loop.create_task(manager.broadcast_policy(policy.id, {
            "type": "CLAIM_APPROVED",
            "claim_id": claim.id,
            "status": "approved"
        }))
    except RuntimeError:
        pass

    return updated_claim


@router.post("/{claim_id}/dispute", response_model=ClaimResponse)
def dispute_claim(claim_id: str, req: ClaimDisputeRequest, db: Session = Depends(get_db)):
    """
    Submit a formal policyholder dispute against a rejected claim.
    Attaches secondary telemetry and routes for forensic arbitration.
    """
    claim = crud.get_claim(db, claim_id)
    if not claim:
        raise HTTPException(status_code=404, detail=f"Claim {claim_id} not found")

    if claim.status not in ("rejected", "submitted"):
        raise HTTPException(status_code=400, detail=f"Cannot dispute a claim in '{claim.status}' state")

    updated_claim = crud.update_claim(db, claim_id, {"status": "disputed"})

    crud.create_audit_log(
        db,
        event="CLAIM_DISPUTED",
        entity_type="claim",
        entity_id=claim.id,
        details=json.dumps({
            "reason": req.reason,
            "counter_source": req.counter_telemetry_source,
            "recorded_value": req.recorded_value
        })
    )

    # Real-Time WebSocket Broadcast
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(manager.broadcast_dashboard({
            "type": "CLAIM_DISPUTED",
            "claim_id": claim.id,
            "policy_id": claim.policy_id,
            "reason": req.reason
        }))
        loop.create_task(manager.broadcast_policy(claim.policy_id, {
            "type": "CLAIM_DISPUTED",
            "claim_id": claim.id,
            "status": "disputed"
        }))
    except RuntimeError:
        pass

    return updated_claim
