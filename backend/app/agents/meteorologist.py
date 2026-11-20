"""
Project Hyperion - Agent 1: Meteorologist Agent
Responsible for real-time weather ingestion, sensor quality analysis, and primary observation telemetry.
"""

import logging
import time
from typing import Dict, Any
from app.services.weather import weather_service

logger = logging.getLogger("hyperion.agents.meteorologist")


class MeteorologistAgent:
    """
    Meteorologist Agent:
    - Queries primary & secondary weather networks
    - Assesses signal confidence
    - Packages structured meteorological observation
    """

    def __init__(self):
        self.name = "Meteorologist"
        self.role = "Primary Weather Data Collector"

    async def collect_observation(self, latitude: float, longitude: float) -> Dict[str, Any]:
        """
        Collects real-time weather observation for coordinates.
        """
        start = time.time()
        logger.info(f"[{self.name}] Ingesting weather data for ({latitude}, {longitude})")
        
        raw_weather = await weather_service.get_current_weather(latitude, longitude)
        duration = time.time() - start

        # Quality scoring
        source = raw_weather.get("source", "UNKNOWN")
        confidence = raw_weather.get("confidence", 0.0)
        
        status = "HEALTHY" if source != "UNAVAILABLE" else "DEGRADED"

        observation = {
            "agent": self.name,
            "status": status,
            "latitude": latitude,
            "longitude": longitude,
            "wind_speed": raw_weather.get("wind_speed", 0.0),
            "wind_speed_raw_int": raw_weather.get("wind_speed_raw_int", 0),
            "temperature": raw_weather.get("temperature"),
            "humidity": raw_weather.get("humidity"),
            "pressure": raw_weather.get("pressure"),
            "source": source,
            "confidence": confidence,
            "timestamp": raw_weather.get("timestamp", int(time.time() * 1000)),
            "latency_ms": round(duration * 1000, 2),
            "cached": raw_weather.get("cached", False)
        }
        
        logger.info(f"[{self.name}] Weather captured: {observation['wind_speed']} m/s via {source} in {observation['latency_ms']}ms")
        return observation


meteorologist_agent = MeteorologistAgent()
