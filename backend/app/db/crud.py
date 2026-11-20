"""
Project Hyperion - Database CRUD Operations
"""

import json
from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import desc, func
from .models import Policy, Claim, WeatherObservation, Transaction, AuditLog


def _check_and_expire_policies(db: Session):
    """Marks policies whose expires_at is in the past as 'expired'."""
    now = datetime.now(timezone.utc)
    # Handle timezone-naive comparison if needed
    stale_policies = db.query(Policy).filter(
        Policy.status == "active",
        Policy.expires_at < now
    ).all()
    for pol in stale_policies:
        pol.status = "expired"
        create_audit_log(
            db,
            event="POLICY_EXPIRED",
            entity_type="policy",
            entity_id=pol.id,
            details=f"Policy reached expiration date {pol.expires_at.isoformat()}"
        )
    if stale_policies:
        db.commit()


# ─────────────────────────────────────────────────────────────
# Policies
# ─────────────────────────────────────────────────────────────

def create_policy(db: Session, policy_in: Dict[str, Any]) -> Policy:
    db_policy = Policy(**policy_in)
    db.add(db_policy)
    db.commit()
    db.refresh(db_policy)
    
    # Audit log
    create_audit_log(
        db,
        event="POLICY_CREATED",
        entity_type="policy",
        entity_id=db_policy.id,
        details=json.dumps({"wallet": db_policy.wallet_address, "coverage": db_policy.coverage})
    )
    return db_policy


def get_policy(db: Session, policy_id: str) -> Optional[Policy]:
    _check_and_expire_policies(db)
    return db.query(Policy).filter(Policy.id == policy_id).first()


def list_policies(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    wallet_address: Optional[str] = None,
    status: Optional[str] = None
) -> List[Policy]:
    _check_and_expire_policies(db)
    query = db.query(Policy)
    if wallet_address:
        query = query.filter(Policy.wallet_address == wallet_address)
    if status:
        query = query.filter(Policy.status == status)
    return query.order_by(desc(Policy.created_at)).offset(skip).limit(limit).all()


def update_policy(db: Session, policy_id: str, updates: Dict[str, Any]) -> Optional[Policy]:
    policy = get_policy(db, policy_id)
    if not policy:
        return None
    for key, value in updates.items():
        if hasattr(policy, key) and value is not None:
            setattr(policy, key, value)
    db.commit()
    db.refresh(policy)
    return policy


def delete_policy(db: Session, policy_id: str) -> bool:
    policy = get_policy(db, policy_id)
    if not policy:
        return False
    db.delete(policy)
    db.commit()
    return True


# ─────────────────────────────────────────────────────────────
# Claims
# ─────────────────────────────────────────────────────────────

def create_claim(db: Session, claim_in: Dict[str, Any]) -> Claim:
    db_claim = Claim(**claim_in)
    db.add(db_claim)
    db.commit()
    db.refresh(db_claim)
    
    # Audit log
    create_audit_log(
        db,
        event="CLAIM_SUBMITTED",
        entity_type="claim",
        entity_id=db_claim.id,
        details=json.dumps({"policy_id": db_claim.policy_id, "payout": db_claim.payout_amount})
    )
    return db_claim


def get_claim(db: Session, claim_id: str) -> Optional[Claim]:
    return db.query(Claim).filter(Claim.id == claim_id).first()


def list_claims(
    db: Session,
    skip: int = 0,
    limit: int = 50,
    policy_id: Optional[str] = None,
    status: Optional[str] = None
) -> List[Claim]:
    query = db.query(Claim)
    if policy_id:
        query = query.filter(Claim.policy_id == policy_id)
    if status:
        query = query.filter(Claim.status == status)
    return query.order_by(desc(Claim.created_at)).offset(skip).limit(limit).all()


def update_claim(db: Session, claim_id: str, updates: Dict[str, Any]) -> Optional[Claim]:
    claim = get_claim(db, claim_id)
    if not claim:
        return None
    for key, value in updates.items():
        if hasattr(claim, key) and value is not None:
            setattr(claim, key, value)
    db.commit()
    db.refresh(claim)
    return claim


# ─────────────────────────────────────────────────────────────
# Weather Observations
# ─────────────────────────────────────────────────────────────

def log_weather_observation(
    db: Session,
    location: str,
    data: str,
    source: str
) -> WeatherObservation:
    obs = WeatherObservation(location=location, data=data, source=source)
    db.add(obs)
    db.commit()
    db.refresh(obs)
    return obs


def get_latest_weather_observation(db: Session, location: str) -> Optional[WeatherObservation]:
    return (
        db.query(WeatherObservation)
        .filter(WeatherObservation.location == location)
        .order_by(desc(WeatherObservation.timestamp))
        .first()
    )


def list_weather_observations(
    db: Session,
    location: Optional[str] = None,
    limit: int = 20
) -> List[WeatherObservation]:
    query = db.query(WeatherObservation)
    if location:
        query = query.filter(WeatherObservation.location == location)
    return query.order_by(desc(WeatherObservation.timestamp)).limit(limit).all()


# ─────────────────────────────────────────────────────────────
# Transactions
# ─────────────────────────────────────────────────────────────

def log_transaction(db: Session, tx_in: Dict[str, Any]) -> Transaction:
    tx = Transaction(**tx_in)
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


def list_transactions(
    db: Session,
    policy_id: Optional[str] = None,
    claim_id: Optional[str] = None,
    limit: int = 50
) -> List[Transaction]:
    query = db.query(Transaction)
    if policy_id:
        query = query.filter(Transaction.policy_id == policy_id)
    if claim_id:
        query = query.filter(Transaction.claim_id == claim_id)
    return query.order_by(desc(Transaction.created_at)).limit(limit).all()


# ─────────────────────────────────────────────────────────────
# Audit Logs
# ─────────────────────────────────────────────────────────────

def create_audit_log(
    db: Session,
    event: str,
    entity_type: str,
    entity_id: Optional[str],
    details: str
) -> AuditLog:
    log_entry = AuditLog(
        event=event,
        entity_type=entity_type,
        entity_id=entity_id,
        details=details
    )
    db.add(log_entry)
    db.commit()
    db.refresh(log_entry)
    return log_entry


def list_audit_logs(db: Session, limit: int = 50) -> List[AuditLog]:
    return db.query(AuditLog).order_by(desc(AuditLog.timestamp)).limit(limit).all()


# ─────────────────────────────────────────────────────────────
# Treasury & Solvency Accounting
# ─────────────────────────────────────────────────────────────

INITIAL_TREASURY_SEED_ADA = 100000.0


def get_treasury_summary(db: Session) -> Dict[str, Any]:
    """
    Computes current protocol treasury metrics:
    - Seed liquidity
    - Inflow from policy premiums
    - Outflow from claim payouts and policy refunds
    - Available liquid reserves
    - Active aggregate liability exposure
    - Solvency reserve ratio
    """
    _check_and_expire_policies(db)

    # Inflows: premium payments
    premium_sum = db.query(func.coalesce(func.sum(Transaction.amount), 0.0)).filter(
        Transaction.tx_type == "premium_payment",
        Transaction.status == "confirmed"
    ).scalar() or 0.0

    # Outflows: claim payouts
    payout_sum = db.query(func.coalesce(func.sum(Transaction.amount), 0.0)).filter(
        Transaction.tx_type == "claim_payout",
        Transaction.status == "confirmed"
    ).scalar() or 0.0

    # Outflows: policy cancellations/refunds
    refund_sum = db.query(func.coalesce(func.sum(Transaction.amount), 0.0)).filter(
        Transaction.tx_type == "policy_refund",
        Transaction.status == "confirmed"
    ).scalar() or 0.0

    available_reserves = INITIAL_TREASURY_SEED_ADA + float(premium_sum) - float(payout_sum) - float(refund_sum)

    # Active exposure (sum of coverage for all active policies)
    active_exposure = db.query(func.coalesce(func.sum(Policy.coverage), 0.0)).filter(
        Policy.status == "active"
    ).scalar() or 0.0

    # Solvency ratio: (available reserves / active exposure) * 100
    if float(active_exposure) > 0:
        solvency_ratio = round((available_reserves / float(active_exposure)) * 100, 2)
    else:
        solvency_ratio = 100.0

    return {
        "initial_seed_ada": INITIAL_TREASURY_SEED_ADA,
        "total_premiums_collected": float(premium_sum),
        "total_payouts_disbursed": float(payout_sum),
        "total_refunds_issued": float(refund_sum),
        "available_reserves_ada": round(available_reserves, 2),
        "active_exposure_ada": round(float(active_exposure), 2),
        "solvency_ratio_pct": solvency_ratio,
        "is_solvent": available_reserves >= float(active_exposure) * 0.20,  # 20% minimum statutory buffer
        "treasury_script_address": "addr_test1wre4w2px5vcv0ygh5pt2yfxkdfqu9m9j63z9w9egh4spg0z3n0d3v"
    }
