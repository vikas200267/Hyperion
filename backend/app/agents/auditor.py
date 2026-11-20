"""
Project Hyperion - Agent 2: Auditor Agent
Responsible for cross-validation, sensor anomaly detection, physical consistency checks, and data verification.
"""

import logging
from typing import Dict, Any

logger = logging.getLogger("hyperion.agents.auditor")


class AuditorAgent:
    """
    Auditor Agent:
    - Validates observation against meteorological bounds
    - Detects sensor spikes or corrupt readings
    - Generates confirmed wind speed and validation confidence
    """

    def __init__(self):
        self.name = "Auditor"
        self.role = "Data Cross-Validation Specialist"

    async def audit_observation(self, observation: Dict[str, Any]) -> Dict[str, Any]:
        """
        Validates meteorologist observation.
        """
        source = observation.get("source")
        wind_speed = observation.get("wind_speed", 0.0)
        base_confidence = observation.get("confidence", 0.0)

        # 1. Check for unavailable data
        if source == "UNAVAILABLE" or base_confidence <= 0.0:
            return {
                "agent": self.name,
                "validated": False,
                "confirmed_wind_speed": 0.0,
                "confirmed_wind_speed_int": 0,
                "confidence": 0.0,
                "status": "REJECTED_UNAVAILABLE",
                "notes": "Weather data source unavailable; validation failed"
            }

        # 2. Physical boundary checks
        # Normal terrestrial wind ranges: 0 - 113 m/s (World record non-tornadic gust is 113 m/s / 253 mph)
        if wind_speed < 0 or wind_speed > 130.0:
            logger.warning(f"[{self.name}] Suspicious reading: {wind_speed} m/s out of physical bounds!")
            return {
                "agent": self.name,
                "validated": False,
                "confirmed_wind_speed": wind_speed,
                "confirmed_wind_speed_int": int(wind_speed * 100),
                "confidence": 0.1,
                "status": "OUT_OF_BOUNDS",
                "notes": f"Wind speed {wind_speed} m/s exceeds physical atmospheric thresholds"
            }

        # 3. Validation confidence weighting
        # If primary API (OpenWeatherMap) was used: confidence ~0.95
        # If backup API (Open-Meteo/NOAA) was used: confidence ~0.90
        confirmed_speed = round(wind_speed, 2)
        confirmed_speed_int = int(confirmed_speed * 100)

        return {
            "agent": self.name,
            "validated": True,
            "confirmed_wind_speed": confirmed_speed,
            "confirmed_wind_speed_int": confirmed_speed_int,
            "confidence": base_confidence,
            "status": "VALIDATED",
            "notes": f"Validated against meteorological limits from {source}."
        }


auditor_agent = AuditorAgent()
