"""
Project Hyperion - SQLAlchemy Database Models
"""

import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Float,
    DateTime,
    ForeignKey,
    Text,
    Index
)
from sqlalchemy.orm import relationship
from .database import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Policy(Base):
    __tablename__ = "policies"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    wallet_address = Column(String, nullable=False, index=True)
    type = Column(String, nullable=False, default="hurricane")  # hurricane, flood, drought, freeze
    premium = Column(Float, nullable=False)
    coverage = Column(Float, nullable=False)
    threshold = Column(Float, nullable=False)  # e.g. 25.0 m/s wind or 100 mm rain
    location_lat = Column(Float, nullable=False)
    location_lon = Column(Float, nullable=False)
    status = Column(String, nullable=False, default="active", index=True)  # active, expired, claimed, cancelled
    created_at = Column(DateTime, default=utc_now)
    expires_at = Column(DateTime, nullable=False)
    tx_hash = Column(String, nullable=True)

    # Relationships
    claims = relationship("Claim", back_populates="policy", cascade="all, delete-orphan")
    transactions = relationship("Transaction", back_populates="policy")


class Claim(Base):
    __tablename__ = "claims"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    policy_id = Column(String, ForeignKey("policies.id", ondelete="CASCADE"), nullable=False, index=True)
    oracle_data = Column(Text, nullable=False)  # JSON payload of oracle trigger
    status = Column(String, nullable=False, default="submitted", index=True)  # submitted, approved, rejected, paid
    payout_amount = Column(Float, nullable=False)
    tx_hash = Column(String, nullable=True)
    created_at = Column(DateTime, default=utc_now)

    # Relationships
    policy = relationship("Policy", back_populates="claims")
    transactions = relationship("Transaction", back_populates="claim")


class WeatherObservation(Base):
    __tablename__ = "weather_observations"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    location = Column(String, nullable=False, index=True)  # "lat,lon" or identifier
    data = Column(Text, nullable=False)  # JSON-serialized observation payload
    source = Column(String, nullable=False)  # OpenWeatherMap, Open-Meteo, UNAVAILABLE
    timestamp = Column(DateTime, default=utc_now, index=True)

    __table_args__ = (
        Index("idx_location_timestamp", "location", "timestamp"),
    )


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    policy_id = Column(String, ForeignKey("policies.id", ondelete="SET NULL"), nullable=True, index=True)
    claim_id = Column(String, ForeignKey("claims.id", ondelete="SET NULL"), nullable=True, index=True)
    tx_type = Column(String, nullable=False)  # premium_payment, claim_payout, oracle_anchor
    amount = Column(Float, nullable=False)
    tx_hash = Column(String, nullable=True, index=True)
    status = Column(String, nullable=False, default="confirmed")  # pending, confirmed, failed
    created_at = Column(DateTime, default=utc_now)

    # Relationships
    policy = relationship("Policy", back_populates="transactions")
    claim = relationship("Claim", back_populates="transactions")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String, primary_key=True, default=generate_uuid, index=True)
    event = Column(String, nullable=False, index=True)
    entity_type = Column(String, nullable=False)
    entity_id = Column(String, nullable=True)
    details = Column(Text, nullable=False)  # JSON or text
    timestamp = Column(DateTime, default=utc_now, index=True)
