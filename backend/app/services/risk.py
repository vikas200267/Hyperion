"""
Project Hyperion - Risk Scoring & Underwriting Service
100% Deterministic Risk Modeling (Zero random numbers)
Computes actuarial risk multipliers and premiums with explainable breakdown.
"""

from datetime import datetime, timezone
from typing import Dict, Any


class RiskEngine:
    """
    Deterministic actuarial risk engine for parametric insurance.
    Evaluates:
      - Policy Type Base Rates
      - Geographic Coordinates / Risk Zones
      - Seasonality / Meteorological Cycles
      - Coverage Tier Scaling
    """

    BASE_RATES = {
        "hurricane": 0.045,  # 4.5% base
        "wind": 0.035,       # 3.5% base
        "flood": 0.038,      # 3.8% base
        "freeze": 0.025,     # 2.5% base
        "drought": 0.030,    # 3.0% base
    }

    def assess_risk(
        self,
        policy_type: str,
        coverage: float,
        latitude: float,
        longitude: float,
        threshold: float,
        target_date: datetime = None
    ) -> Dict[str, Any]:
        """
        Calculates deterministic premium and risk breakdown.
        """
        if target_date is None:
            target_date = datetime.now(timezone.utc)

        p_type = policy_type.lower().strip()
        base_rate = self.BASE_RATES.get(p_type, 0.035)

        # 1. Location Risk Factor
        location_factor, risk_zone = self._calculate_location_factor(latitude, longitude, p_type)

        # 2. Seasonality Factor
        season_factor = self._calculate_season_factor(target_date.month, p_type, latitude)

        # 3. Coverage Volume Tier Factor
        coverage_factor = self._calculate_coverage_factor(coverage)

        # 4. Threshold Sensitivity Factor
        threshold_factor = self._calculate_threshold_factor(threshold, p_type)

        # Composite Rate
        final_rate = base_rate * location_factor * season_factor * coverage_factor * threshold_factor
        
        # Calculate premium
        premium = round(max(coverage * final_rate, 10.0), 2)  # minimum premium 10 ADA/USD

        # Normalized risk score 0.0 to 1.0
        normalized_score = round(min(max(final_rate / 0.12, 0.05), 0.99), 3)

        explanation = (
            f"Risk profile for {p_type.capitalize()} at ({latitude:.2f}, {longitude:.2f}) evaluated in {risk_zone} zone: "
            f"Base rate {base_rate*100:.1f}%, location multiplier {location_factor:.2f}x, seasonal multiplier {season_factor:.2f}x "
            f"(month {target_date.month}), coverage tier multiplier {coverage_factor:.2f}x, threshold factor {threshold_factor:.2f}x."
        )

        return {
            "policy_type": p_type,
            "coverage": coverage,
            "threshold": threshold,
            "premium": premium,
            "risk_score": normalized_score,
            "risk_zone": risk_zone,
            "breakdown": {
                "base_rate": round(base_rate, 4),
                "location_factor": round(location_factor, 3),
                "season_factor": round(season_factor, 3),
                "coverage_factor": round(coverage_factor, 3),
                "threshold_factor": round(threshold_factor, 3),
                "effective_rate": round(final_rate, 4),
            },
            "explanation": explanation
        }

    def _calculate_location_factor(self, lat: float, lon: float, p_type: str) -> tuple[float, str]:
        # Atlantic & Gulf Coast Hurricane Alley (Florida, Bahamas, Gulf of Mexico, Caribbean)
        if 20.0 <= lat <= 32.0 and -98.0 <= lon <= -60.0:
            if 24.0 <= lat <= 28.5 and -83.0 <= lon <= -79.0:
                # South Florida / Miami High-Impact coastal zone
                return (1.80, "HIGH_RISK_COASTAL")
            return (1.45, "MODERATE_HIGH_RISK")

        # Pacific Typhoon Alley (Philippines, Taiwan, South Japan)
        if 10.0 <= lat <= 35.0 and 120.0 <= lon <= 145.0:
            return (1.70, "HIGH_RISK_PACIFIC")

        # US Central Tornado / Severe Wind Corridor
        if 32.0 <= lat <= 44.0 and -100.0 <= lon <= -85.0:
            if p_type in ["wind", "storm"]:
                return (1.50, "HIGH_RISK_SEVERE_WIND")
            return (1.20, "MODERATE_RISK")

        # Northern Freeze Belt
        if lat >= 45.0 or lat <= -45.0:
            if p_type == "freeze":
                return (1.60, "HIGH_RISK_FREEZE")
            return (1.10, "STANDARD_RISK")

        # Equatorial / Tropics
        if abs(lat) < 15.0:
            if p_type == "flood":
                return (1.40, "MODERATE_HIGH_FLOOD")
            return (0.95, "LOW_RISK_EQUATORIAL")

        # Standard inland / temperate
        return (1.00, "STANDARD_RISK")

    def _calculate_season_factor(self, month: int, p_type: str, lat: float) -> float:
        if p_type in ["hurricane", "storm", "wind"]:
            # Northern Hemisphere Atlantic hurricane season: Jun(6) - Nov(11), peak Aug(8)-Oct(10)
            if lat >= 0:
                if month in [8, 9, 10]:
                    return 1.60
                elif month in [6, 7, 11]:
                    return 1.30
                else:
                    return 0.70
            else:
                # Southern Hemisphere cyclone season: Nov(11) - Apr(4)
                if month in [1, 2, 3]:
                    return 1.60
                elif month in [11, 12, 4]:
                    return 1.30
                else:
                    return 0.70

        if p_type == "freeze":
            # Winter months
            if lat >= 0 and month in [12, 1, 2]:
                return 1.65
            elif lat < 0 and month in [6, 7, 8]:
                return 1.65
            return 0.60

        if p_type == "flood":
            # Spring runoff / rainy season
            if month in [3, 4, 5]:
                return 1.35
            return 1.00

        return 1.00

    def _calculate_coverage_factor(self, coverage: float) -> float:
        if coverage <= 1000:
            return 1.15
        elif coverage <= 10000:
            return 1.00
        elif coverage <= 50000:
            return 0.95
        else:
            return 0.90

    def _calculate_threshold_factor(self, threshold: float, p_type: str) -> float:
        # Lower threshold means higher probability of triggering -> higher premium
        if p_type in ["hurricane", "wind"]:
            # Threshold in m/s: 20 m/s (~45 mph, gale) to 35 m/s (~78 mph, cat 1+)
            if threshold <= 18.0:
                return 1.35
            elif threshold <= 25.0:
                return 1.00
            elif threshold <= 33.0:
                return 0.80
            else:
                return 0.65
        return 1.00


risk_engine = RiskEngine()
