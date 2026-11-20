"""
Project Hyperion - Live Weather API Endpoints
Real-time weather ingestion with multi-tiered provider failover and SQLite persistence.
"""

import json
from typing import Optional, List
from fastapi import APIRouter, Depends, Query, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.db import get_db, crud
from app.services.weather import weather_service

router = APIRouter()


class WeatherResponse(BaseModel):
    status: str
    source: str
    latitude: float
    longitude: float
    wind_speed: float
    wind_speed_raw_int: int
    wind_direction: Optional[float] = None
    temperature: Optional[float] = None
    humidity: Optional[float] = None
    pressure: Optional[float] = None
    description: Optional[str] = None
    confidence: float
    timestamp: int
    cached: bool = False
    cache_age_seconds: Optional[int] = None


@router.get("/", response_model=WeatherResponse)
async def get_live_weather(
    lat: float = Query(..., ge=-90.0, le=90.0, description="Latitude"),
    lon: float = Query(..., ge=-180.0, le=180.0, description="Longitude"),
    db: Session = Depends(get_db)
):
    """
    Fetch real-time weather observation for coordinates.
    Never returns mock/random numbers. Returns status: UNAVAILABLE if external feeds are down.
    """
    data = await weather_service.get_current_weather(lat, lon)
    
    # Persist observation log
    try:
        crud.log_weather_observation(
            db=db,
            location=f"{round(lat, 4)},{round(lon, 4)}",
            data=json.dumps(data),
            source=data.get("source", "UNKNOWN")
        )
    except Exception:
        pass  # Non-blocking log

    return data


@router.get("/history")
def get_weather_history(
    location: Optional[str] = Query(None, description="Coordinates e.g. 25.76,-80.19"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """Retrieve recent historical observations logged in database."""
    obs_list = crud.list_weather_observations(db, location=location, limit=limit)
    return [
        {
            "id": o.id,
            "location": o.location,
            "source": o.source,
            "data": json.loads(o.data) if o.data else {},
            "timestamp": o.timestamp
        }
        for o in obs_list
    ]
