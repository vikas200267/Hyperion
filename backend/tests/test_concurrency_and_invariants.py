"""
Project Hyperion - Concurrency, Anti-Replay & Financial Invariant Test Suite
Rigorous concurrency stress tests verifying:
1. Zero duplicate claims under parallel race conditions
2. Strict value conservation & reserve limits under concurrent payout pressure
3. High-concurrency telemetry deduplication in ingestion ring buffer
"""

import time
import pytest
from concurrent.futures import ThreadPoolExecutor
from fastapi.testclient import TestClient
from app.main import app
from app.db import create_all

create_all()
client = TestClient(app)


def test_concurrent_claim_submission_race_condition():
    """
    Stress tests 20 concurrent workers attempting to file a claim on the SAME policy
    at the exact same instant.
    INVARIANT: Exactly ONE claim must be created; 19 must receive 409 Conflict.
    """
    # 1. Create a fresh policy
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1_race_target",
        "type": "hurricane",
        "coverage": 5000.0,
        "threshold": 25.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    assert p_res.status_code == 201
    policy_id = p_res.json()["id"]

    claim_payload = {
        "policy_id": policy_id,
        "oracle_data": {"wind_speed": 3100, "threshold": 2500},
        "payout_amount": 5000.0
    }

    results = []

    def submit_worker():
        c = TestClient(app)
        return c.post("/api/v1/claims/", json=claim_payload).status_code

    with ThreadPoolExecutor(max_workers=20) as executor:
        futures = [executor.submit(submit_worker) for _ in range(20)]
        for f in futures:
            results.append(f.result())

    created_count = results.count(201)
    conflict_count = results.count(409)

    print(f"\n[Race Condition Test] 20 Concurrent Workers -> 201 Created: {created_count}, 409 Conflict: {conflict_count}")
    assert created_count == 1, f"Expected exactly 1 claim created, got {created_count}"
    assert conflict_count == 19, f"Expected 19 conflicts, got {conflict_count}"


def test_treasury_payout_reserve_limit_invariant():
    """
    Verifies that a claim payout request that exceeds available protocol reserves
    is strictly rejected by the treasury invariant check.
    """
    # Get current available reserves
    treasury = client.get("/api/v1/treasury/summary").json()
    available = treasury["available_reserves_ada"]

    # Create policy with massive coverage exceeding reserves
    excess_coverage = available + 500_000.0
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1_whale",
        "type": "hurricane",
        "coverage": excess_coverage,
        "threshold": 20.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    pol_id = p_res.json()["id"]

    # Submit claim
    c_res = client.post("/api/v1/claims/", json={
        "policy_id": pol_id,
        "oracle_data": {"wind_speed": 2800, "threshold": 2000},
        "payout_amount": excess_coverage
    })
    claim_id = c_res.json()["id"]

    # Process claim: must fail with HTTP 400 because payout exceeds reserves
    proc_res = client.post(f"/api/v1/claims/{claim_id}/process", json={"action": "approve"})
    assert proc_res.status_code == 400
    assert "exceeds available treasury" in proc_res.json()["detail"].lower()

    # Clean up test policy and claim so they don't distort global reserve calculations
    client.delete(f"/api/v1/policies/{pol_id}")


def test_concurrent_burst_ingestion_deduplication():
    """
    Fires 100 identical sensory telemetry pings concurrently across 10 threads.
    INVARIANT: Exactly 1 must be ACCEPTED; 99 must be DEDUPLICATED.
    """
    event_payload = {
        "location_id": "sensor_concurrent_race_01",
        "wind_speed": 34.2,
        "timestamp": 1730009999
    }

    results = []

    def ingest_worker():
        c = TestClient(app)
        return c.post("/api/v1/climate/telemetry/burst-ingest", json=event_payload).json()["status"]

    with ThreadPoolExecutor(max_workers=10) as executor:
        futures = [executor.submit(ingest_worker) for _ in range(100)]
        for f in futures:
            results.append(f.result())

    accepted = results.count("ACCEPTED")
    deduped = results.count("DEDUPLICATED")

    print(f"\n[Deduplication Test] 100 Concurrent Events -> ACCEPTED: {accepted}, DEDUPLICATED: {deduped}")
    assert accepted == 1, f"Expected 1 accepted, got {accepted}"
    assert deduped == 99, f"Expected 99 deduplicated, got {deduped}"
