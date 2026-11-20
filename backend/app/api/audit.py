"""
Project Hyperion - Audit Log API Endpoints
Exposes the immutable audit trail for transparency and compliance.
"""

from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session
from app.db import get_db, crud

router = APIRouter()


class AuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event: str
    entity_type: str
    entity_id: Optional[str] = None
    details: str
    timestamp: datetime


@router.get("/", response_model=List[AuditLogResponse])
def list_audit_logs(
    limit: int = Query(50, ge=1, le=200, description="Max entries to return"),
    db: Session = Depends(get_db),
):
    """List audit log entries, most recent first."""
    return crud.list_audit_logs(db, limit=limit)
