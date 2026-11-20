"""
Project Hyperion - WebSocket Real-Time Telemetry Endpoints
Provides live dashboard updates, server-sent weather push, and policy-specific monitoring feeds.
"""

import asyncio
import json
import time
import logging
from typing import Dict, Set
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.oracle_signer import oracle_signer
from app.services.weather import weather_service
from app.services.cache import fast_cache
from app.services.ingestion import ingestion_pipeline

logger = logging.getLogger("hyperion.api.ws")
router = APIRouter()


class ConnectionManager:
    """Manages active WebSocket connections for dashboard and per-policy subscribers."""

    def __init__(self):
        self.dashboard_connections: Set[WebSocket] = set()
        self.policy_connections: Dict[str, Set[WebSocket]] = {}

    async def connect_dashboard(self, websocket: WebSocket):
        await websocket.accept()
        self.dashboard_connections.add(websocket)
        logger.info(f"Dashboard client connected. Active: {len(self.dashboard_connections)}")

    def disconnect_dashboard(self, websocket: WebSocket):
        self.dashboard_connections.discard(websocket)
        logger.info(f"Dashboard client disconnected. Active: {len(self.dashboard_connections)}")

    async def connect_policy(self, policy_id: str, websocket: WebSocket):
        await websocket.accept()
        if policy_id not in self.policy_connections:
            self.policy_connections[policy_id] = set()
        self.policy_connections[policy_id].add(websocket)
        logger.info(f"Policy subscriber connected to {policy_id}. Active: {len(self.policy_connections[policy_id])}")

    def disconnect_policy(self, policy_id: str, websocket: WebSocket):
        if policy_id in self.policy_connections:
            self.policy_connections[policy_id].discard(websocket)
            if not self.policy_connections[policy_id]:
                del self.policy_connections[policy_id]
        logger.info(f"Policy subscriber disconnected from {policy_id}")

    async def broadcast_dashboard(self, message: dict):
        text = json.dumps(message)
        dead = []
        for ws in self.dashboard_connections:
            try:
                await ws.send_text(text)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.dashboard_connections.discard(ws)

    async def broadcast_policy(self, policy_id: str, message: dict):
        if policy_id not in self.policy_connections:
            return
        text = json.dumps(message)
        dead = []
        for ws in self.policy_connections[policy_id]:
            try:
                await ws.send_text(text)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.policy_connections[policy_id].discard(ws)


manager = ConnectionManager()


async def _server_push_weather_loop(websocket: WebSocket, lat: float, lon: float, interval: float = 30.0):
    """Server-side push: periodically fetch fresh weather and broadcast to this client."""
    while True:
        try:
            await asyncio.sleep(interval)
            w = await weather_service.get_current_weather(lat, lon)
            msg = {
                "type": "WEATHER_UPDATE",
                "data": w,
                "server_push": True,
                "pushed_at": int(time.time() * 1000)
            }
            await websocket.send_json(msg)
        except (asyncio.CancelledError, WebSocketDisconnect):
            break
        except Exception:
            break


@router.websocket("/dashboard")
async def websocket_dashboard(websocket: WebSocket):
    """
    WebSocket endpoint for real-time protocol dashboard:
    Streams weather metrics, oracle status, system telemetry, and policy/claim lifecycle events.
    Server pushes fresh weather every 30s automatically.
    """
    await manager.connect_dashboard(websocket)
    push_task = None
    try:
        # Send initial state snapshot
        await websocket.send_json({
            "type": "INITIAL_STATE",
            "oracle_status": "ready",
            "oracle_vk": oracle_signer.get_public_key_hex(),
            "cache_stats": fast_cache.stats,
            "pipeline_stats": ingestion_pipeline.metrics,
            "timestamp": int(time.time() * 1000)
        })

        # Start server-side weather push (default: Miami)
        push_task = asyncio.create_task(_server_push_weather_loop(websocket, 25.76, -80.19))

        while True:
            # Keep connection alive & handle incoming messages
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
            else:
                try:
                    payload = json.loads(data)
                    if payload.get("type") == "POLL_WEATHER":
                        lat = payload.get("lat", 25.76)
                        lon = payload.get("lon", -80.19)
                        w = await weather_service.get_current_weather(lat, lon)
                        await websocket.send_json({"type": "WEATHER_UPDATE", "data": w})
                        # Update the push task to use the new coordinates
                        if push_task:
                            push_task.cancel()
                        push_task = asyncio.create_task(_server_push_weather_loop(websocket, lat, lon))

                    elif payload.get("type") == "GET_TELEMETRY":
                        await websocket.send_json({
                            "type": "TELEMETRY_SNAPSHOT",
                            "cache": fast_cache.stats,
                            "pipeline": ingestion_pipeline.metrics,
                            "timestamp": int(time.time() * 1000)
                        })
                except Exception:
                    pass
    except WebSocketDisconnect:
        manager.disconnect_dashboard(websocket)
    except Exception as e:
        logger.error(f"Dashboard WS error: {e}")
        manager.disconnect_dashboard(websocket)
    finally:
        if push_task:
            push_task.cancel()


@router.websocket("/policy/{policy_id}")
async def websocket_policy(websocket: WebSocket, policy_id: str):
    """
    WebSocket endpoint for live monitoring updates on a specific policy.
    Receives lifecycle events (CLAIM_SUBMITTED, CLAIM_APPROVED, POLICY_CANCELLED) in real time.
    """
    await manager.connect_policy(policy_id, websocket)
    try:
        await websocket.send_json({
            "type": "POLICY_SUBSCRIBED",
            "policy_id": policy_id,
            "status": "monitoring_active"
        })

        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect_policy(policy_id, websocket)
    except Exception as e:
        logger.error(f"Policy WS error: {e}")
        manager.disconnect_policy(policy_id, websocket)
