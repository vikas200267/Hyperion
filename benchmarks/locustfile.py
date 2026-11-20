"""
Project Hyperion - Distributed Locust Load Testing Script
Targeting 100,000 simulated concurrent insurance policyholders & weather stations.
"""

from locust import HttpUser, task, between
import random


class HyperionPolicyholderUser(HttpUser):
    wait_time = between(0.1, 0.5)

    @task(5)
    def view_threat_intelligence(self):
        self.client.get("/api/v1/climate/threats")

    @task(4)
    def check_telemetry(self):
        self.client.get("/api/v1/weather/?lat=25.76&lon=-80.19")

    @task(3)
    def query_risk_quotation(self):
        self.client.post("/api/v1/risk/assess", json={
            "policy_type": "hurricane",
            "coverage": 10000.0,
            "latitude": 25.76,
            "longitude": -80.19,
            "threshold": 25.0
        })

    @task(2)
    def run_risk_twin_simulation(self):
        self.client.post("/api/v1/climate/risk-twin/simulate", json={
            "latitude": 25.76,
            "longitude": -80.19,
            "asset_value_ada": 75000.0,
            "coverage_limit_ada": 15000.0,
            "threshold_ms": 28.0,
            "iterations": 500
        })

    @task(1)
    def inspect_treasury_solvency(self):
        self.client.get("/api/v1/treasury/summary")


class WeatherStationMeshUser(HttpUser):
    wait_time = between(0.01, 0.05)

    @task
    def burst_telemetry_ping(self):
        station_id = f"noaa_buoy_{random.randint(1000, 9999)}"
        self.client.post("/api/v1/climate/telemetry/burst-ingest", json={
            "location_id": station_id,
            "wind_speed": round(random.uniform(15.0, 38.0), 2),
            "timestamp": int(random.random() * 100000)
        })
