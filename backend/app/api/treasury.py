"""
Project Hyperion - Treasury & Financial Solvency API Endpoints
Real-time treasury accounting, reserve ratio monitoring, and transaction auditing.
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session
from datetime import datetime
from app.db import get_db, crud

router = APIRouter()


class TreasurySummaryResponse(BaseModel):
    initial_seed_ada: float
    total_premiums_collected: float
    total_payouts_disbursed: float
    total_refunds_issued: float
    available_reserves_ada: float
    active_exposure_ada: float
    solvency_ratio_pct: float
    is_solvent: bool
    treasury_script_address: str


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    policy_id: Optional[str] = None
    claim_id: Optional[str] = None
    tx_type: str
    amount: float
    tx_hash: Optional[str] = None
    status: str
    created_at: datetime


@router.get("/summary", response_model=TreasurySummaryResponse)
def get_treasury_summary(db: Session = Depends(get_db)):
    """Retrieve protocol solvency, liquid reserves, and exposure metrics."""
    return crud.get_treasury_summary(db)


@router.get("/transactions", response_model=List[TransactionResponse])
def list_treasury_transactions(
    policy_id: Optional[str] = Query(None, description="Filter by policy ID"),
    claim_id: Optional[str] = Query(None, description="Filter by claim ID"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """List financial transactions recorded across policies and claims."""
    return crud.list_transactions(db, policy_id=policy_id, claim_id=claim_id, limit=limit)
