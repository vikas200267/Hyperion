"""
Project Hyperion - Proof of Trigger API Endpoints
Generates and independently verifies cryptographic proof bundles for parametric claims.
"""

from typing import Optional, Dict, Any
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.db import get_db, crud
from app.services.proof_of_trigger import proof_engine

router = APIRouter()


class GenerateProofRequest(BaseModel):
    policy_id: str = Field(..., description="Cardano Policy ID")
    location_id: str = Field(..., description="Location name or station identifier")
    wind_speed_ms: float = Field(..., ge=0.0, description="Measured sustained wind speed (m/s)")
    threshold_ms: float = Field(default=25.0, ge=0.0, description="Policy trigger threshold (m/s)")
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    on_chain_tx_hash: Optional[str] = Field(None, description="Optional Cardano Preprod tx hash")
    secondary_source: Optional[str] = Field(None)
    secondary_wind_speed: Optional[float] = Field(None)


class VerifyProofRequest(BaseModel):
    proof_bundle: Dict[str, Any] = Field(..., description="Full proof bundle JSON to verify")


@router.post("/generate")
def generate_proof(req: GenerateProofRequest, db: Session = Depends(get_db)):
    """
    Constructs a complete cryptographic Proof-of-Trigger bundle.
    Includes Ed25519 signature, canonical CBOR digest, and multi-source consensus.
    """
    try:
        bundle = proof_engine.generate_proof_bundle(
            policy_id=req.policy_id,
            location_id=req.location_id,
            wind_speed_ms=req.wind_speed_ms,
            threshold_ms=req.threshold_ms,
            latitude=req.latitude,
            longitude=req.longitude,
            on_chain_tx_hash=req.on_chain_tx_hash,
            secondary_source=req.secondary_source,
            secondary_wind_speed=req.secondary_wind_speed
        )

        # Log audit trail in DB
        try:
            crud.log_audit_event(
                db=db,
                actor="ProofOfTriggerEngine",
                action="GENERATE_PROOF",
                resource_type="proof_bundle",
                resource_id=bundle["proof_id"],
                details=f"Proof generated for policy {req.policy_id} (wind: {req.wind_speed_ms} m/s, threshold: {req.threshold_ms} m/s)"
            )
        except Exception:
            pass

        return {
            "status": "success",
            "proof_id": bundle["proof_id"],
            "bundle": bundle
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate proof bundle: {str(e)}")


@router.post("/verify")
def verify_proof(req: VerifyProofRequest):
    """
    Independently verifies the cryptographic signature, hash integrity, and trigger state
    of a submitted proof bundle.
    """
    verification = proof_engine.verify_proof_bundle(req.proof_bundle)
    return {
        "status": "success" if verification.get("valid") else "failed",
        "verification": verification
    }
