"""
Project Hyperion - Risk Scoring API Endpoint
Exposes deterministic risk underwriting calculation and premium quotations.
"""

from typing import Optional, Dict, Any
from fastapi import APIRouter
from pydantic import BaseModel, Field
from app.services.risk import risk_engine
from app.services.basis_risk import basis_risk_engine

router = APIRouter()


class RiskAssessRequest(BaseModel):
    policy_type: str = Field(default="hurricane", description="hurricane, wind, flood, freeze, drought")
    coverage: float = Field(..., gt=0, description="Requested coverage amount in ADA or USD")
    latitude: float = Field(..., ge=-90.0, le=90.0, description="Target latitude")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Target longitude")
    threshold: float = Field(default=25.0, gt=0, description="Parametric threshold (e.g. wind speed m/s)")


class BasisRiskRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    threshold_ms: float = Field(default=25.0, gt=0)
    asset_type: str = Field(default="residential_structure")
    elevation_m: float = Field(default=3.0)


@router.post("/assess")
def assess_risk(req: RiskAssessRequest):
    """
    Calculate deterministic premium quotation and actuarial breakdown.
    No randomness. Fully explainable.
    """
    result = risk_engine.assess_risk(
        policy_type=req.policy_type,
        coverage=req.coverage,
        latitude=req.latitude,
        longitude=req.longitude,
        threshold=req.threshold
    )
    return {
        "status": "success",
        "data": result
    }


@router.post("/basis-risk")
def evaluate_basis_risk(req: BasisRiskRequest):
    """
    Evaluates spatial distance degradation, elevation differential, and basis risk distribution
    for insured asset coordinates against reference meteorological stations.
    """
    result = basis_risk_engine.evaluate_basis_risk(
        asset_lat=req.latitude,
        asset_lon=req.longitude,
        trigger_threshold_ms=req.threshold_ms,
        asset_type=req.asset_type,
        asset_elevation_m=req.elevation_m
    )
    return result
