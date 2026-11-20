"""
Project Hyperion - Multi-Oracle Truth Engine
Cross-source event validation with Bayesian uncertainty handling, weighted multi-station consensus,
outlier detection, and automatic Human-in-the-Loop (HITL) escalation.
"""

import math
import logging
from typing import Dict, Any, List

logger = logging.getLogger("hyperion.truth_engine")


class MultiOracleTruthEngine:
    """
    Consensus engine that cross-audits heterogeneous meteorological reports.
    Computes weighted statistical consensus and flags high-variance observations
    for human arbitrator review instead of silently gambling with smart contract payouts.
    """

    def adjudicate_multi_station_consensus(
        self,
        observations: List[Dict[str, Any]],
        threshold_ms: float
    ) -> Dict[str, Any]:
        """
        Adjudicates multi-oracle consensus across multiple independent telemetry sources.
        """
        if not observations:
            return {
                "consensus_status": "NO_DATA",
                "is_triggered": False,
                "confidence_score": 0.0,
                "uncertainty_level": "UNKNOWN",
                "escalate_to_hitl": True,
                "reason": "Zero weather observations received."
            }

        # Extract values and source weights
        # Primary meteorological models (NOAA/ECMWF) weighted higher than generic APIs
        weights = {
            "Open-Meteo/NOAA": 1.25,
            "OpenWeatherMap": 1.0,
            "NOAA_KMIA": 1.30,
            "ECMWF_HRES": 1.20,
            "SYNOPTIC_METAR": 1.15,
        }

        weighted_values = []
        total_weight = 0.0
        raw_speeds = []

        for obs in observations:
            source = obs.get("source", "generic")
            w = weights.get(source, 1.0)
            spd = float(obs.get("wind_speed", 0.0))
            raw_speeds.append(spd)
            weighted_values.append(spd * w)
            total_weight += w

        weighted_mean = sum(weighted_values) / total_weight if total_weight > 0 else 0.0

        # Calculate standard deviation (variance across feeds)
        variance = sum((s - weighted_mean) ** 2 for s in raw_speeds) / len(raw_speeds)
        std_dev = math.sqrt(variance)

        # 95% confidence interval bound: mean +- 1.96 * (std_dev / sqrt(n))
        margin_of_error = 1.96 * (std_dev / math.sqrt(len(raw_speeds)))
        lower_bound = max(0.0, weighted_mean - margin_of_error)
        upper_bound = weighted_mean + margin_of_error

        # Determine uncertainty classification
        if std_dev < 1.5:
            uncertainty = "LOW_UNCERTAINTY"
            confidence = min(0.98, max(0.85, 1.0 - (std_dev / 10.0)))
        elif std_dev < 3.0:
            uncertainty = "MODERATE_UNCERTAINTY"
            confidence = 0.75
        else:
            uncertainty = "HIGH_UNCERTAINTY"
            confidence = 0.50

        # Boundary Conflict Check:
        # If lower_bound < threshold <= upper_bound, observations conflict directly across the payout boundary!
        boundary_conflict = (lower_bound < threshold_ms <= upper_bound) or (upper_bound >= threshold_ms > lower_bound)
        is_triggered = weighted_mean >= threshold_ms

        # Escalation condition
        needs_hitl = (uncertainty == "HIGH_UNCERTAINTY") or (boundary_conflict and std_dev > 1.8)

        # Outlier detection
        outliers = []
        for obs in observations:
            spd = float(obs.get("wind_speed", 0.0))
            if std_dev > 0.01:
                z_score = abs(spd - weighted_mean) / std_dev
                if z_score > 2.0:
                    outliers.append({
                        "source": obs.get("source"),
                        "speed_ms": spd,
                        "z_score": round(z_score, 2),
                    })

        return {
            "consensus_status": "CONVERGED" if not needs_hitl else "ESCALATED_TO_ARBITRATION",
            "weighted_mean_wind_ms": round(weighted_mean, 2),
            "threshold_ms": threshold_ms,
            "is_triggered": is_triggered,
            "standard_deviation_ms": round(std_dev, 2),
            "credible_interval_95_pct": {
                "lower_ms": round(lower_bound, 2),
                "upper_ms": round(upper_bound, 2),
            },
            "uncertainty_level": uncertainty,
            "confidence_score": round(confidence, 2),
            "escalate_to_hitl": needs_hitl,
            "boundary_conflict_detected": boundary_conflict,
            "outlier_sensors": outliers,
            "stations_evaluated_count": len(observations),
            "provenance": [
                {
                    "source": o.get("source"),
                    "speed_ms": o.get("wind_speed"),
                    "timestamp": o.get("timestamp"),
                }
                for o in observations
            ]
        }


truth_engine = MultiOracleTruthEngine()
