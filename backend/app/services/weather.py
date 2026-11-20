"""
Project Hyperion - Weather Service
Real-time weather ingestion with multi-source fallback (OpenWeatherMap -> Open-Meteo/NOAA -> UNAVAILABLE)
Includes 60-second caching to respect API rate limits.
NEVER uses mock or random data.
"""

import time
import logging
from typing import Dict, Any, Optional
import aiohttp
from app.config import settings
from app.services.cache import fast_cache, weather_circuit_breaker, CircuitBreakerOpenException

logger = logging.getLogger("hyperion.services.weather")


class WeatherService:
    """
    Consolidated Weather Service:
    - Primary: OpenWeatherMap API (/data/2.5/weather)
    - Backup: Open-Meteo / NOAA meteorological API
    - Cache: HighSpeedCache (LRU with sub-millisecond access and eviction)
    - Circuit Breaker: Adaptive protection against degraded upstream providers
    - Fallback: Strict UNAVAILABLE state when APIs are unreachable
    """

    def __init__(self, cache_ttl: int = 60):
        self.cache_ttl = cache_ttl

    def _cache_key(self, lat: float, lon: float) -> str:
        # Round to 2 decimal places (~1.1 km precision) for caching
        return f"weather:{round(lat, 2)}:{round(lon, 2)}"

    async def get_current_weather(self, lat: float, lon: float) -> Dict[str, Any]:
        """
        Fetch structured weather data for given coordinates.
        Never generates random values.
        """
        cache_key = self._cache_key(lat, lon)
        cached_result = await fast_cache.get(cache_key)
        if cached_result:
            result = dict(cached_result)
            result["cached"] = True
            return result

        # 1. Try Primary: OpenWeatherMap (if circuit breaker is healthy)
        if settings.OPENWEATHER_API_KEY and settings.OPENWEATHER_API_KEY != "your_key_here":
            try:
                await weather_circuit_breaker.check()
                owm_data = await self._fetch_openweathermap(lat, lon)
                if owm_data:
                    await weather_circuit_breaker.record_success()
                    await fast_cache.set(cache_key, owm_data, ttl=self.cache_ttl)
                    return owm_data
                else:
                    await weather_circuit_breaker.record_failure()
            except CircuitBreakerOpenException:
                logger.warning("Weather circuit breaker OPEN: skipping OpenWeatherMap")

        # 2. Try Secondary Backup: Open-Meteo (NOAA / global numerical weather prediction)
        try:
            backup_data = await self._fetch_openmeteo_backup(lat, lon)
            if backup_data:
                await fast_cache.set(cache_key, backup_data, ttl=self.cache_ttl)
                return backup_data
        except Exception as e:
            logger.warning(f"Open-Meteo backup failure: {e}")

        # 3. Both failed or unavailable: Return UNAVAILABLE status
        logger.warning(f"All weather sources unavailable for ({lat}, {lon})")
        unavailable_data = {
            "status": "unavailable",
            "source": "UNAVAILABLE",
            "latitude": lat,
            "longitude": lon,
            "wind_speed": 0.0,
            "wind_speed_raw_int": 0,  # m/s * 100
            "wind_direction": None,
            "temperature": None,
            "humidity": None,
            "pressure": None,
            "description": "Weather data service temporarily unavailable",
            "confidence": 0.0,
            "timestamp": int(time.time() * 1000),
            "cached": False,
        }
        return unavailable_data

    async def _fetch_openweathermap(self, lat: float, lon: float) -> Optional[Dict[str, Any]]:
        url = "https://api.openweathermap.org/data/2.5/weather"
        params = {
            "lat": str(lat),
            "lon": str(lon),
            "appid": settings.OPENWEATHER_API_KEY,
            "units": "metric",
        }
        try:
            timeout = aiohttp.ClientTimeout(total=5.0)
            connector = aiohttp.TCPConnector(ssl=False)
            async with aiohttp.ClientSession(timeout=timeout, connector=connector) as session:
                async with session.get(url, params=params) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        wind = data.get("wind", {})
                        main = data.get("main", {})
                        weather_arr = data.get("weather", [{}])
                        desc = weather_arr[0].get("description", "Unknown") if weather_arr else "Unknown"
                        
                        wind_speed = float(wind.get("speed", 0.0))
                        timestamp_ms = int(data.get("dt", time.time()) * 1000)

                        return {
                            "status": "success",
                            "source": "OpenWeatherMap",
                            "latitude": lat,
                            "longitude": lon,
                            "wind_speed": wind_speed,
                            "wind_speed_raw_int": int(wind_speed * 100),
                            "wind_direction": wind.get("deg"),
                            "temperature": main.get("temp"),
                            "humidity": main.get("humidity"),
                            "pressure": main.get("pressure"),
                            "description": desc,
                            "confidence": 0.95,
                            "timestamp": timestamp_ms,
                            "cached": False,
                        }
                    else:
                        logger.warning(f"OpenWeatherMap returned HTTP {resp.status} for ({lat}, {lon})")
                        return None
        except Exception as e:
            logger.warning(f"OpenWeatherMap request failed: {e}")
            return None

    async def _fetch_openmeteo_backup(self, lat: float, lon: float) -> Optional[Dict[str, Any]]:
        """
        Backup meteorological source using Open-Meteo (NOAA / GFS / ECMWF models).
        Requires no API key, reliable public uptime.
        """
        url = "https://api.open-meteo.com/v1/forecast"
        params = {
            "latitude": str(lat),
            "longitude": str(lon),
            "current": "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure",
            "wind_speed_unit": "ms"
        }
        try:
            timeout = aiohttp.ClientTimeout(total=5.0)
            connector = aiohttp.TCPConnector(ssl=False)
            async with aiohttp.ClientSession(timeout=timeout, connector=connector) as session:
                async with session.get(url, params=params) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        curr = data.get("current", {})
                        wind_speed = float(curr.get("wind_speed_10m", 0.0))
                        timestamp_ms = int(time.time() * 1000)

                        return {
                            "status": "success",
                            "source": "Open-Meteo/NOAA",
                            "latitude": lat,
                            "longitude": lon,
                            "wind_speed": wind_speed,
                            "wind_speed_raw_int": int(wind_speed * 100),
                            "wind_direction": curr.get("wind_direction_10m"),
                            "temperature": curr.get("temperature_2m"),
                            "humidity": curr.get("relative_humidity_2m"),
                            "pressure": curr.get("surface_pressure"),
                            "description": "Meteorological observation (NOAA/ECMWF)",
                            "confidence": 0.90,
                            "timestamp": timestamp_ms,
                            "cached": False,
                        }
                    else:
                        logger.warning(f"Open-Meteo backup returned HTTP {resp.status}")
                        return None
        except Exception as e:
            logger.warning(f"Open-Meteo backup request failed: {e}")
            return None


weather_service = WeatherService(cache_ttl=settings.WEATHER_CACHE_TTL)
