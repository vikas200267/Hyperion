"""
Project Hyperion - Global Climate Intelligence & Ingestion API Endpoints
Real-time regional threat monitoring, Risk Twin simulation, Multi-Oracle Truth Engine,
and hyperscale burst telemetry ingestion.
"""

import asyncio
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
import aiohttp
from fastapi import APIRouter, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.services.risk_twin import risk_twin
from app.services.truth_engine import truth_engine
from app.services.ingestion import ingestion_pipeline
from app.services.cache import fast_cache
from app.services.weather import weather_service

router = APIRouter()


class RiskTwinSimulationRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    asset_value_ada: float = Field(default=50000.0, gt=0)
    coverage_limit_ada: float = Field(default=10000.0, gt=0)
    threshold_ms: float = Field(default=25.0, gt=0)
    iterations: int = Field(default=5000, ge=100, le=20000)


class MultiOracleAdjudicationRequest(BaseModel):
    observations: Optional[List[Dict[str, Any]]] = None
    latitude: Optional[float] = Field(default=25.76, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=-80.19, ge=-180.0, le=180.0)
    threshold_ms: float = Field(default=25.0, gt=0)


class TelemetryEventRequest(BaseModel):
    location_id: str = Field(...)
    wind_speed: float = Field(..., ge=0)
    timestamp: Optional[int] = None
    pressure_hpa: Optional[float] = None
    source: Optional[str] = "anemometer_mesh"


@router.post("/risk-twin/simulate")
def simulate_risk_twin(req: RiskTwinSimulationRequest):
    """
    Executes a high-resolution physics-informed Monte Carlo simulation for a specific location.
    Quantifies Solvency II tail risk (VaR 99.5%, TVaR) and optimizes parametric trigger parameters.
    """
    return risk_twin.run_monte_carlo_simulation(
        latitude=req.latitude,
        longitude=req.longitude,
        asset_value_ada=req.asset_value_ada,
        coverage_limit_ada=req.coverage_limit_ada,
        threshold_ms=req.threshold_ms,
        iterations=req.iterations
    )


@router.post("/truth-engine/adjudicate")
async def adjudicate_multi_oracle(req: MultiOracleAdjudicationRequest):
    """
    Executes cross-source consensus verification across heterogeneous weather feeds.
    If observations are omitted, fetches live feeds concurrently from OpenWeatherMap and Open-Meteo/NOAA.
    """
    observations = req.observations
    if not observations:
        lat = req.latitude if req.latitude is not None else 25.76
        lon = req.longitude if req.longitude is not None else -80.19
        owm_obs, meteo_obs = await asyncio.gather(
            weather_service._fetch_openweathermap(lat, lon),
            weather_service._fetch_openmeteo_backup(lat, lon),
            return_exceptions=True,
        )
        observations = [
            obs for obs in (owm_obs, meteo_obs)
            if isinstance(obs, dict) and obs.get("status") == "success"
        ]

    return truth_engine.adjudicate_multi_station_consensus(
        observations=observations,
        threshold_ms=req.threshold_ms
    )


@router.post("/telemetry/burst-ingest")
async def ingest_telemetry_burst(event: TelemetryEventRequest):
    """
    Ultra-low-latency (<0.5ms) burst ingestion of IoT / NOAA weather station telemetry.
    Deduplicates events and buffers them in an asynchronous queue.
    """
    result = await ingestion_pipeline.ingest_telemetry_event(event.model_dump())
    return result


@router.get("/telemetry/pipeline-stats")
def get_pipeline_metrics():
    """Retrieve throughput, ring buffer depth, and cache hit metrics."""
    return {
        "ingestion_pipeline": ingestion_pipeline.metrics,
        "cache": fast_cache.stats
    }


_MONITORED_CORRIDORS = [
    {"corridor_id": "ATL_TROPICAL_BASIN_01", "name": "North Atlantic & Caribbean Basin", "lat": 25.76, "lon": -80.19, "stations": 142, "nws_area": "FL"},
    {"corridor_id": "GULF_COAST_02", "name": "Gulf of Mexico Coastal Shelf", "lat": 29.95, "lon": -90.07, "stations": 88, "nws_area": "LA"},
    {"corridor_id": "FL_STRAITS_03", "name": "Florida Straits & Key West Outer Shelf", "lat": 24.55, "lon": -81.78, "stations": 45, "nws_area": "FL"},
]


async def _fetch_nws_alert_counts() -> Dict[str, int]:
    """Fetch active Severe/Extreme NWS weather alerts by state code."""
    counts: Dict[str, int] = {}
    try:
        timeout = aiohttp.ClientTimeout(total=4.0)
        headers = {"User-Agent": "HyperionParametricProtocol/1.0"}
        async with aiohttp.ClientSession(timeout=timeout, headers=headers) as session:
            async with session.get("https://api.weather.gov/alerts/active?status=actual&severity=Extreme,Severe") as resp:
                if resp.status == 200:
                    data = await resp.json()
                    for feat in data.get("features", []):
                        area_desc = (feat.get("properties", {}).get("areaDesc") or "").upper()
                        for code in ("FL", "LA", "TX", "NC", "SC"):
                            if code in area_desc:
                                counts[code] = counts.get(code, 0) + 1
    except Exception:
        pass
    return counts


@router.get("/threats")
async def get_regional_threats():
    """
    Returns active monitored meteorological threat corridors with live weather telemetry
    and NOAA/NWS active alert counts. Cached briefly for fast read throughput.
    """
    cache_key = "climate:regional_threats"
    cached = await fast_cache.get(cache_key)
    if cached:
        return cached

    weather_results, nws_counts = await asyncio.gather(
        asyncio.gather(*(weather_service.get_current_weather(c["lat"], c["lon"]) for c in _MONITORED_CORRIDORS)),
        _fetch_nws_alert_counts(),
    )

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    threats = []
    for corridor, wx in zip(_MONITORED_CORRIDORS, weather_results):
        live_ok = isinstance(wx, dict) and wx.get("status") != "unavailable"
        wind_ms = float(wx.get("wind_speed") or 0.0) if live_ok else 0.0
        active_alerts = nws_counts.get(corridor["nws_area"], 0)

        if not live_ok:
            activity = "UNAVAILABLE"
            threat_type = "FEED_UNAVAILABLE"
        elif wind_ms >= 33.0:
            activity = "EXTREME"
            threat_type = "HURRICANE"
        elif wind_ms >= 17.5 or active_alerts > 0:
            activity = "ELEVATED"
            threat_type = "TROPICAL_STORM"
        elif wind_ms >= 10.0:
            activity = "MODERATE"
            threat_type = "HIGH_SURF"
        else:
            activity = "NORMAL"
            threat_type = "NOMINAL"

        threats.append({
            "corridor_id": corridor["corridor_id"],
            "name": corridor["name"],
            "current_activity_level": activity,
            "active_systems": active_alerts,
            "monitored_stations": corridor["stations"],
            "max_sustained_wind_ms": round(wind_ms, 2),
            "primary_threat_type": threat_type,
            "source": wx.get("source", "UNAVAILABLE") if isinstance(wx, dict) else "UNAVAILABLE",
            "last_updated": now_iso,
        })

    await fast_cache.set(cache_key, threats, ttl=30)
    return threats
