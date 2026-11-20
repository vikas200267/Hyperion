"""
Project Hyperion - Basis-Risk Intelligence Engine
Quantifies and minimizes the discrepancy between station-level parametric triggers
and actual on-the-ground customer asset damage.
"""

import math
from typing import Dict, Any, List, Optional


class BasisRiskIntelligenceEngine:
    """
    Evaluates spatial attenuation, distance degradation, and topographic factors
    to provide policyholders with transparent basis-risk analysis.
    """

    # Reference meteorological stations with verified coordinates
    REFERENCE_STATIONS = [
        {"id": "NOAA_KMIA", "name": "Miami International Airport", "lat": 25.7959, "lon": -80.2870, "elevation_m": 2.7},
        {"id": "NOAA_KMTH", "name": "Florida Keys Marathon", "lat": 24.7262, "lon": -81.0514, "elevation_m": 1.5},
        {"id": "NOAA_KTPA", "name": "Tampa International Airport", "lat": 27.9755, "lon": -82.5332, "elevation_m": 7.9},
        {"id": "NOAA_KMSY", "name": "Louis Armstrong New Orleans", "lat": 29.9934, "lon": -90.2580, "elevation_m": 1.2},
        {"id": "NOAA_TJSJ", "name": "Luis Muñoz Marín San Juan", "lat": 18.4394, "lon": -66.0018, "elevation_m": 3.0},
    ]

    def _haversine_distance_km(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        """Calculate great circle distance between two points in kilometers."""
        r = 6371.0  # Earth radius in km
        phi1, phi2 = math.radians(lat1), math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlambda = math.radians(lon2 - lon1)

        a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
        c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
        return r * c

    def evaluate_basis_risk(
        self,
        asset_lat: float,
        asset_lon: float,
        trigger_threshold_ms: float,
        asset_type: str = "residential_structure",
        asset_elevation_m: float = 3.0
    ) -> Dict[str, Any]:
        """
        Calculates basis risk metrics and provides actionable mitigation recommendations.
        """
        # 1. Find nearest reporting weather station
        nearest_station = None
        min_dist_km = float("inf")

        for station in self.REFERENCE_STATIONS:
            dist = self._haversine_distance_km(asset_lat, asset_lon, station["lat"], station["lon"])
            if dist < min_dist_km:
                min_dist_km = dist
                nearest_station = station

        if not nearest_station:
            nearest_station = self.REFERENCE_STATIONS[0]
            min_dist_km = self._haversine_distance_km(asset_lat, asset_lon, nearest_station["lat"], nearest_station["lon"])

        # 2. Distance attenuation curve: Wind correlation decays over distance
        # Characteristic spatial correlation length for tropical cyclone winds ~ 35 km
        correlation_length_km = 35.0
        spatial_correlation = math.exp(-min_dist_km / correlation_length_km)

        # 3. Elevation gradient adjustment: Wind velocity profile follows power law
        elevation_delta = asset_elevation_m - nearest_station["elevation_m"]
        elevation_factor = 1.0 + (0.015 * elevation_delta / 10.0)  # ~1.5% wind change per 10m height delta

        # 4. Basis risk composite score (0 = perfect alignment, 100 = severe basis risk)
        distance_penalty = min(50.0, (min_dist_km / 50.0) * 50.0)
        elevation_penalty = min(20.0, abs(elevation_delta) * 0.5)
        basis_risk_score = round(distance_penalty + elevation_penalty, 1)

        # 5. Probabilistic basis risk distribution
        # Downside basis risk: Customer suffers damage, but index doesn't trigger
        # Upside basis risk: Index triggers, but customer suffers negligible damage
        downside_risk_pct = round((1.0 - spatial_correlation) * 18.5, 1)
        upside_risk_pct = round((1.0 - spatial_correlation) * 12.0, 1)

        # 6. Quality rating
        if basis_risk_score < 15.0:
            rating = "MINIMAL"
            rating_desc = "Excellent station coverage. Trigger closely mirrors on-site damage."
            color = "green"
        elif basis_risk_score < 35.0:
            rating = "MODERATE"
            rating_desc = "Good correlation. Standard basis risk within normal InsurTech benchmarks."
            color = "blue"
        elif basis_risk_score < 55.0:
            rating = "ELEVATED"
            rating_desc = "Notable distance from station. Multi-station mesh recommended."
            color = "amber"
        else:
            rating = "HIGH"
            rating_desc = "Significant spatial separation. Recommend localized IoT sensor integration."
            color = "red"

        # 7. Recommended threshold adjustment
        recommended_offset_ms = round((1.0 - spatial_correlation) * 2.5, 2)
        recommended_trigger = round(trigger_threshold_ms - recommended_offset_ms, 2)

        return {
            "status": "success",
            "asset_location": {
                "latitude": asset_lat,
                "longitude": asset_lon,
                "asset_type": asset_type,
                "elevation_m": asset_elevation_m
            },
            "nearest_reporting_station": {
                "station_id": nearest_station["id"],
                "station_name": nearest_station["name"],
                "distance_km": round(min_dist_km, 2),
                "station_elevation_m": nearest_station["elevation_m"],
                "elevation_delta_m": round(elevation_delta, 1)
            },
            "basis_risk_metrics": {
                "basis_risk_score": basis_risk_score,  # 0 to 100
                "spatial_correlation_r": round(spatial_correlation, 3),
                "explained_variance_r2": round(spatial_correlation ** 2, 3),
                "downside_risk_probability_pct": downside_risk_pct,
                "upside_risk_probability_pct": upside_risk_pct,
                "rating": rating,
                "rating_description": rating_desc,
                "rating_color": color
            },
            "optimization_recommendations": {
                "configured_threshold_ms": trigger_threshold_ms,
                "recommended_optimized_threshold_ms": recommended_trigger,
                "suggested_offset_ms": recommended_offset_ms,
                "multi_station_mesh_available": True,
                "iot_hyperlocal_boost_eligible": min_dist_km > 25.0
            }
        }


basis_risk_engine = BasisRiskIntelligenceEngine()
