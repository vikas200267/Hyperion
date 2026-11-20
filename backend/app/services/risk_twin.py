"""
Project Hyperion - Hyperion Risk Twin (Spatial Digital Risk Simulation Engine)
Continuous location-specific physics & stochastic risk modeling:
- Holland parametric hurricane wind field decay model
- Gumbel extreme value distribution for return period calculation
- Monte Carlo synthetic storm simulation (10,000 iterations)
- Actuarial Solvency II capital metrics: AAL, VaR (99.5%), TVaR (Tail VaR)
"""

import math
import random
import logging
from typing import Dict, Any, List

logger = logging.getLogger("hyperion.risk_twin")


class RiskTwinEngine:
    """
    Physics-informed digital twin that simulates catastrophic weather risk
    at precise geographic coordinates to deliver optimal parametric trigger designs.
    """

    def holland_wind_field(
        self,
        radius_km: float,
        central_pressure_hpa: float = 950.0,
        env_pressure_hpa: float = 1013.0,
        r_max_km: float = 35.0,
        holland_b: float = 1.35,
        lat: float = 25.76
    ) -> float:
        """
        Calculates gradient wind velocity (m/s) at distance radius_km using Holland's Equation.
        """
        if radius_km <= 0:
            return 0.0

        delta_p = (env_pressure_hpa - central_pressure_hpa) * 100.0  # Pa
        rho = 1.15  # Air density kg/m^3
        f = 2 * 7.2921e-5 * math.sin(math.radians(lat))  # Coriolis parameter

        r_ratio = (r_max_km / radius_km) ** holland_b
        exponent = math.exp(-r_ratio)

        core_term = (holland_b / rho) * r_ratio * delta_p * exponent
        coriolis_term = ((radius_km * 1000.0 * f) / 2.0) ** 2

        val = math.sqrt(max(0.0, core_term + coriolis_term)) - ((radius_km * 1000.0 * f) / 2.0)
        return round(val, 2)

    def calculate_gumbel_return_period(self, wind_speed_ms: float, mu: float = 22.0, beta: float = 5.2) -> float:
        """
        Computes the statistical return period in years for extreme wind events using Gumbel Extreme Value distribution.
        """
        # CDF F(x) = exp(-exp(-(x - mu)/beta))
        z = (wind_speed_ms - mu) / beta
        cdf = math.exp(-math.exp(-z))
        exceedance_prob = max(0.0001, 1.0 - cdf)
        return round(1.0 / exceedance_prob, 1)

    def run_monte_carlo_simulation(
        self,
        latitude: float,
        longitude: float,
        asset_value_ada: float,
        coverage_limit_ada: float,
        threshold_ms: float,
        iterations: int = 5000
    ) -> Dict[str, Any]:
        """
        Runs 5,000 synthetic storm seasons to quantify downside tail risk,
        expected annual loss (AAL), Solvency II VaR (99.5%), and TVaR.
        """
        # Determine coastal vulnerability coefficient by latitude/longitude
        is_coastal_fl = (24.0 <= latitude <= 31.0) and (-88.0 <= longitude <= -79.0)
        base_rate = 0.08 if is_coastal_fl else 0.035

        # Seeded pseudo-randomness for deterministic reproducibility
        rng = random.Random(int(latitude * 1000 + longitude * 100))

        simulated_losses: List[float] = []
        triggered_events = 0

        for _ in range(iterations):
            # Storm occurrence probability
            has_storm = rng.random() < base_rate
            if not has_storm:
                simulated_losses.append(0.0)
                continue

            # Storm intensity sampled from GEV / Gumbel distribution via inverse transform
            u = max(1e-6, min(1.0 - 1e-6, rng.random()))
            sim_wind = 22.0 - 5.2 * math.log(-math.log(u))
            distance_km = rng.uniform(5.0, 80.0)
            local_wind = self.holland_wind_field(radius_km=distance_km, central_pressure_hpa=rng.uniform(915, 970), lat=latitude)
            effective_wind = max(sim_wind * 0.7, local_wind)

            # Parametric trigger evaluation
            if effective_wind >= threshold_ms:
                triggered_events += 1
                simulated_losses.append(coverage_limit_ada)
            else:
                simulated_losses.append(0.0)

        simulated_losses.sort()
        n = len(simulated_losses)

        aal = sum(simulated_losses) / n
        var_995_idx = int(n * 0.995)
        var_995 = simulated_losses[min(var_995_idx, n - 1)]

        tail_losses = simulated_losses[var_995_idx:]
        tvar_995 = sum(tail_losses) / len(tail_losses) if tail_losses else var_995
        trigger_prob = triggered_events / n

        return {
            "latitude": latitude,
            "longitude": longitude,
            "monte_carlo_iterations": iterations,
            "annual_trigger_probability_pct": round(trigger_prob * 100, 2),
            "expected_annual_loss_ada": round(aal, 2),
            "solvency_var_99_5_ada": round(var_995, 2),
            "tail_var_tvar_ada": round(tvar_995, 2),
            "recommended_solvency_buffer_ada": round(tvar_995 * 1.15, 2),
            "wind_gradient_profile_sample": [
                {"distance_km": r, "wind_speed_ms": self.holland_wind_field(r, lat=latitude)}
                for r in [10, 25, 35, 50, 75, 100]
            ],
            "calibrated_optimal_threshold_ms": round(threshold_ms * 0.96, 1) if trigger_prob < 0.01 else threshold_ms,
        }


risk_twin = RiskTwinEngine()
