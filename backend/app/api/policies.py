"""
Project Hyperion - Policies API Endpoints
Full CRUD operations for parametric insurance policies.
"""

import asyncio
from datetime import datetime, timezone, timedelta
from typing import List, Optional
import re
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, ConfigDict, field_validator
from sqlalchemy.orm import Session
from app.db import get_db, crud
from app.services.risk import risk_engine
from app.services.cardano import cardano_service
from app.api.ws import manager

router = APIRouter()


class PolicyCreateRequest(BaseModel):
    wallet_address: str = Field(..., description="Cardano wallet address (addr_test... or stake...)")
    type: str = Field(default="hurricane", description="Policy type: hurricane, wind, flood, freeze, drought")
    coverage: float = Field(..., gt=0, description="Coverage amount in ADA or USD")
    threshold: float = Field(..., gt=0, description="Parametric trigger threshold (e.g. wind speed in m/s)")
    location_lat: float = Field(..., ge=-90.0, le=90.0, description="Latitude")
    location_lon: float = Field(..., ge=-180.0, le=180.0, description="Longitude")
    premium: Optional[float] = Field(None, description="Optional manual premium; calculated if not provided")
    expires_at: Optional[datetime] = Field(None, description="Expiration date; defaults to 30 days")
    tx_hash: Optional[str] = Field(None, description="On-chain policy minting transaction hash")

    @field_validator("wallet_address")
    @classmethod
    def validate_cardano_address(cls, v: str) -> str:
        addr = v.strip()
        # Accept Cardano Bech32 addresses (addr1, addr_test1, stake1, stake_test1) or hex/testnet identifiers (>= 15 chars)
        if not (addr.startswith("addr1") or addr.startswith("addr_test1") or
                addr.startswith("stake1") or addr.startswith("stake_test1") or
                (len(addr) >= 15 and re.match(r"^[a-zA-Z0-9_]+$", addr))):
            raise ValueError(f"Invalid Cardano address format: '{addr}'. Must be Bech32 (addr1..., addr_test1...) or valid wallet id.")
        return addr


class PolicyUpdateRequest(BaseModel):
    status: Optional[str] = Field(None, description="active, expired, claimed, cancelled")
    tx_hash: Optional[str] = None
    threshold: Optional[float] = None
    coverage: Optional[float] = None


class PolicyResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    wallet_address: str
    type: str
    premium: float
    coverage: float
    threshold: float
    location_lat: float
    location_lon: float
    status: str
    created_at: datetime
    expires_at: datetime
    tx_hash: Optional[str] = None


@router.post("/", response_model=PolicyResponse, status_code=status.HTTP_201_CREATED)
async def create_policy(req: PolicyCreateRequest, db: Session = Depends(get_db)):
    """Create a new parametric insurance policy."""
    # If premium not explicitly provided, calculate via deterministic risk engine
    premium = req.premium
    if premium is None:
        risk_result = risk_engine.assess_risk(
            policy_type=req.type,
            coverage=req.coverage,
            latitude=req.location_lat,
            longitude=req.location_lon,
            threshold=req.threshold
        )
        premium = risk_result["premium"]

    expires_at = req.expires_at or (datetime.now(timezone.utc) + timedelta(days=30))

    policy_dict = {
        "wallet_address": req.wallet_address,
        "type": req.type,
        "coverage": req.coverage,
        "threshold": req.threshold,
        "location_lat": req.location_lat,
        "location_lon": req.location_lon,
        "premium": premium,
        "expires_at": expires_at,
        "tx_hash": req.tx_hash,
        "status": "active"
    }

    policy = crud.create_policy(db, policy_dict)

    tx_status = "confirmed"
    if policy.tx_hash and cardano_service.is_configured:
        tx_check = await cardano_service.verify_transaction(policy.tx_hash)
        tx_status = "confirmed" if tx_check.get("verified") else "pending_confirmation"

    # Log financial inflow transaction
    crud.log_transaction(db, {
        "policy_id": policy.id,
        "tx_type": "premium_payment",
        "amount": policy.premium,
        "tx_hash": policy.tx_hash,
        "status": tx_status
    })

    # WebSocket Real-Time Broadcast
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(manager.broadcast_dashboard({
            "type": "POLICY_CREATED",
            "policy_id": policy.id,
            "policy_type": policy.type,
            "coverage": policy.coverage,
            "premium": policy.premium
        }))
    except RuntimeError:
        pass

    return policy


@router.get("/", response_model=List[PolicyResponse])
def list_policies(
    wallet_address: Optional[str] = Query(None, description="Filter by wallet address"),
    status: Optional[str] = Query(None, description="Filter by status (active, claimed, expired)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """List policies with optional filters."""
    return crud.list_policies(db, skip=skip, limit=limit, wallet_address=wallet_address, status=status)


@router.get("/{policy_id}", response_model=PolicyResponse)
def get_policy(policy_id: str, db: Session = Depends(get_db)):
    """Fetch policy details by ID."""
    policy = crud.get_policy(db, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail=f"Policy with id '{policy_id}' not found")
    return policy


@router.put("/{policy_id}", response_model=PolicyResponse)
def update_policy(policy_id: str, req: PolicyUpdateRequest, db: Session = Depends(get_db)):
    """Update policy status or details."""
    updates = req.model_dump(exclude_unset=True)
    policy = crud.update_policy(db, policy_id, updates)
    if not policy:
        raise HTTPException(status_code=404, detail=f"Policy with id '{policy_id}' not found")
    return policy


@router.post("/{policy_id}/cancel", response_model=PolicyResponse)
def cancel_policy(policy_id: str, db: Session = Depends(get_db)):
    """Cancel an active policy and issue a prorated treasury refund."""
    policy = crud.get_policy(db, policy_id)
    if not policy:
        raise HTTPException(status_code=404, detail=f"Policy with id '{policy_id}' not found")

    if policy.status != "active":
        raise HTTPException(status_code=400, detail=f"Cannot cancel policy in '{policy.status}' state")

    # Check if there are any active or approved claims
    claims = crud.list_claims(db, policy_id=policy_id)
    if any(c.status in ("submitted", "approved", "paid") for c in claims):
        raise HTTPException(status_code=400, detail="Cannot cancel policy with pending or processed claims")

    # Prorated refund calculation: remaining term ratio minus 10% administration fee
    now = datetime.now(timezone.utc)
    # Ensure policy dates have timezone or compare timestamps
    created_ts = policy.created_at.timestamp() if policy.created_at else now.timestamp()
    expires_ts = policy.expires_at.timestamp() if policy.expires_at else now.timestamp() + 2592000
    now_ts = now.timestamp()

    total_seconds = max(1.0, expires_ts - created_ts)
    elapsed_seconds = max(0.0, now_ts - created_ts)
    remaining_ratio = max(0.0, min(1.0, (total_seconds - elapsed_seconds) / total_seconds))
    refund_amount = round(policy.premium * remaining_ratio * 0.90, 2)

    updated_policy = crud.update_policy(db, policy_id, {"status": "cancelled"})

    # Log refund transaction
    if refund_amount > 0:
        crud.log_transaction(db, {
            "policy_id": policy.id,
            "tx_type": "policy_refund",
            "amount": refund_amount,
            "status": "confirmed"
        })

    crud.create_audit_log(
        db,
        event="POLICY_CANCELLED",
        entity_type="policy",
        entity_id=policy.id,
        details=f"Policy cancelled by holder. Prorated refund of {refund_amount} ADA issued."
    )

    # WebSocket Real-Time Broadcast
    try:
        loop = asyncio.get_running_loop()
        loop.create_task(manager.broadcast_dashboard({
            "type": "POLICY_CANCELLED",
            "policy_id": policy.id,
            "refund_amount": refund_amount
        }))
        loop.create_task(manager.broadcast_policy(policy.id, {
            "type": "POLICY_CANCELLED",
            "policy_id": policy.id,
            "refund_amount": refund_amount
        }))
    except RuntimeError:
        pass

    return updated_policy


@router.delete("/{policy_id}")
def delete_policy(policy_id: str, db: Session = Depends(get_db)):
    """Delete or cancel a policy."""
    success = crud.delete_policy(db, policy_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Policy with id '{policy_id}' not found")
    return {"status": "success", "message": f"Policy {policy_id} deleted"}
