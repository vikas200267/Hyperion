"""
Project Hyperion - Treasury & Financial Solvency API Endpoints
Real-time treasury accounting, reserve ratio monitoring, and transaction auditing.
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session
from datetime import datetime
from app.db import get_db, crud
from app.services.cardano import cardano_service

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
    on_chain_tvl_ada: Optional[float] = None
    on_chain_synced: bool = False
    validator_hashes: Dict[str, str] = {}


class SubmitTxRequest(BaseModel):
    cbor_hex: str = Field(..., min_length=10, description="Signed Cardano transaction CBOR hex")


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
async def get_treasury_summary(db: Session = Depends(get_db)):
    """Retrieve protocol solvency, liquid reserves, live on-chain TVL, and Plutus validator hashes."""
    summary = crud.get_treasury_summary(db)
    on_chain_tvl = await cardano_service.get_address_balance_ada(summary["treasury_script_address"])
    summary["on_chain_tvl_ada"] = on_chain_tvl
    summary["on_chain_synced"] = on_chain_tvl is not None
    summary["validator_hashes"] = cardano_service.validator_hashes
    return summary


@router.get("/tx/{tx_hash}/verify")
async def verify_cardano_tx(tx_hash: str):
    """Verify a Cardano Preprod transaction hash via Blockfrost."""
    return await cardano_service.verify_transaction(tx_hash)


@router.post("/tx/submit")
async def submit_cardano_tx(req: SubmitTxRequest):
    """Submit a signed Cardano transaction CBOR hex to Cardano Preprod."""
    res = await cardano_service.submit_cbor_tx(req.cbor_hex)
    if not res.get("submitted") and res.get("status") != "unconfigured_no_blockfrost_key":
        raise HTTPException(status_code=400, detail=res)
    return res


@router.get("/transactions", response_model=List[TransactionResponse])
def list_treasury_transactions(
    policy_id: Optional[str] = Query(None, description="Filter by policy ID"),
    claim_id: Optional[str] = Query(None, description="Filter by claim ID"),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """List financial transactions recorded across policies and claims."""
    return crud.list_transactions(db, policy_id=policy_id, claim_id=claim_id, limit=limit)
