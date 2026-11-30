"""
Integration and Unit Tests for Hyperion Consolidated Backend
"""

import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.db import create_all

# Initialize database tables
create_all()

client = TestClient(app)


def test_root():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "operational"
    assert data["version"] == "1.0.0"


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["components"]["database"] == "connected"
    assert data["components"]["oracle_signer"] == "ready"
    assert data["components"]["weather_service"] == "ready"


def test_weather_endpoint():
    # Miami coordinates
    response = client.get("/api/v1/weather/?lat=25.76&lon=-80.19")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "source" in data
    assert "wind_speed" in data
    assert "wind_speed_raw_int" in data
    assert data["source"] in ["OpenWeatherMap", "Open-Meteo/NOAA", "UNAVAILABLE"]


def test_risk_assess():
    payload = {
        "policy_type": "hurricane",
        "coverage": 10000.0,
        "latitude": 25.76,
        "longitude": -80.19,
        "threshold": 25.0
    }
    response = client.post("/api/v1/risk/assess", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    res = data["data"]
    assert res["premium"] > 0
    assert 0.0 < res["risk_score"] < 1.0
    assert "breakdown" in res
    assert res["breakdown"]["base_rate"] > 0


def test_policy_crud():
    # 1. Create Policy
    create_payload = {
        "wallet_address": "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3n0d3v82eqhcwfdezax",
        "type": "hurricane",
        "coverage": 5000.0,
        "threshold": 25.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    }
    create_res = client.post("/api/v1/policies/", json=create_payload)
    assert create_res.status_code == 201
    policy = create_res.json()
    policy_id = policy["id"]
    assert policy["wallet_address"] == create_payload["wallet_address"]
    assert policy["coverage"] == 5000.0
    assert policy["premium"] > 0
    assert policy["status"] == "active"

    # 2. Get Policy
    get_res = client.get(f"/api/v1/policies/{policy_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == policy_id

    # 3. List Policies
    list_res = client.get("/api/v1/policies/")
    assert list_res.status_code == 200
    assert len(list_res.json()) >= 1

    # 4. Update Policy
    update_res = client.put(f"/api/v1/policies/{policy_id}", json={"status": "expired"})
    assert update_res.status_code == 200
    assert update_res.json()["status"] == "expired"

    # 5. Delete Policy
    del_res = client.delete(f"/api/v1/policies/{policy_id}")
    assert del_res.status_code == 200
    assert client.get(f"/api/v1/policies/{policy_id}").status_code == 404


def test_oracle_status_and_trigger():
    # Status
    status_res = client.get("/api/v1/oracle/status")
    assert status_res.status_code == 200
    data = status_res.json()
    assert "oracle_vk" in data
    assert len(data["oracle_vk"]) == 64

    # Trigger without admin key must be rejected
    unauth_res = client.post("/api/v1/oracle/trigger", json={
        "policy_id": "00" * 28,
        "location_id": "miami_coastal",
        "wind_speed": 28.5
    })
    assert unauth_res.status_code == 401

    # Trigger with admin key succeeds
    from app.config import settings
    trigger_payload = {
        "policy_id": "00" * 28,
        "location_id": "miami_coastal",
        "wind_speed": 28.5
    }
    trigger_res = client.post(
        "/api/v1/oracle/trigger",
        json=trigger_payload,
        headers={"X-Admin-Key": settings.ADMIN_API_KEY},
    )
    assert trigger_res.status_code == 200
    res_data = trigger_res.json()
    assert res_data["wind_speed"] == 2850
    assert len(res_data["signature"]) == 128


def test_cip8_wallet_auth_challenge_and_verify():
    from nacl.signing import SigningKey
    sk = SigningKey.generate()
    vk_hex = sk.verify_key.encode().hex()
    addr = "addr_test1qz2fxv2umyhttkxyxp8x0dlpdt3k6cwng5pxj3jhsydzer3n0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgs68faae"

    ch_res = client.post("/api/v1/auth/challenge", json={"address": addr})
    assert ch_res.status_code == 200
    ch = ch_res.json()

    sig_hex = sk.sign(ch["message"].encode("utf-8")).signature.hex()
    ver_res = client.post("/api/v1/auth/verify", json={
        "address": addr,
        "nonce": ch["nonce"],
        "signature": sig_hex,
        "key": vk_hex,
    })
    assert ver_res.status_code == 200
    assert ver_res.json()["authenticated"] is True

    # Replay of same nonce must fail
    replay_res = client.post("/api/v1/auth/verify", json={
        "address": addr,
        "nonce": ch["nonce"],
        "signature": sig_hex,
        "key": vk_hex,
    })
    assert replay_res.status_code == 401


def test_oracle_swarm_run():
    payload = {
        "policy_id": "01" * 28,
        "location_id": "miami_fl",
        "latitude": 25.76,
        "longitude": -80.19,
        "threshold_wind_speed": 20.0
    }
    response = client.post("/api/v1/oracle/run", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "observation" in data
    assert "audit" in data
    assert "decision" in data
    assert "signature" in data["decision"]


def test_claims_lifecycle():
    # Create active policy first
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1claim",
        "type": "hurricane",
        "coverage": 12000.0,
        "threshold": 25.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    policy = p_res.json()
    policy_id = policy["id"]

    # Submit claim
    oracle_payload = {
        "policy_id": "00" * 28,
        "location_id": "miami_fl",
        "wind_speed": 2800,  # 28.0 m/s > 25.0 m/s threshold
        "measurement_time": 1730000000000,
        "nonce": 12345
    }
    claim_res = client.post("/api/v1/claims/", json={
        "policy_id": policy_id,
        "oracle_data": oracle_payload,
        "payout_amount": 12000.0
    })
    assert claim_res.status_code == 201
    claim = claim_res.json()
    claim_id = claim["id"]
    assert claim["status"] == "submitted"

    # Process claim
    proc_res = client.post(f"/api/v1/claims/{claim_id}/process", json={
        "action": "approve",
        "payout_tx_hash": "tx_mock_hash_12345"
    })
    assert proc_res.status_code == 200
    assert proc_res.json()["status"] == "approved"

    # Verify policy marked claimed
    p_updated = client.get(f"/api/v1/policies/{policy_id}").json()
    assert p_updated["status"] == "claimed"


def test_forensics_report():
    payload = {
        "oracle_payload": {
            "policy_id": "pol_test_001",
            "location_id": "Miami_FL_ZoneA",
            "wind_speed": 3150,
            "threshold": 2500,
            "measurement_time": 1730000000000,
            "nonce": 42,
            "signature": "ab" * 64
        },
        "policy_metadata": {
            "coverage_type": "hurricane_cat2",
            "payout": 25000
        }
    }
    res = client.post("/api/v1/forensics/report", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "report" in data
    assert len(data["report"]) > 100


def test_websocket_dashboard():
    with client.websocket_connect("/ws/dashboard") as ws:
        init_msg = ws.receive_json()
        assert init_msg["type"] == "INITIAL_STATE"
        assert init_msg["oracle_status"] == "ready"
        ws.send_text("ping")
        resp = ws.receive_text()
        assert resp == "pong"


def test_treasury_and_reserves():
    res = client.get("/api/v1/treasury/summary")
    assert res.status_code == 200
    data = res.json()
    assert "available_reserves_ada" in data
    assert "solvency_ratio_pct" in data
    assert data["available_reserves_ada"] > 0
    assert data["is_solvent"] is True

    # Check transactions endpoint
    tx_res = client.get("/api/v1/treasury/transactions")
    assert tx_res.status_code == 200
    assert isinstance(tx_res.json(), list)


def test_policy_cancellation_and_refund():
    # 1. Create policy
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1cancel",
        "type": "hurricane",
        "coverage": 4000.0,
        "threshold": 25.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    assert p_res.status_code == 201
    policy_id = p_res.json()["id"]

    # 2. Cancel policy
    cancel_res = client.post(f"/api/v1/policies/{policy_id}/cancel")
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"

    # 3. Verify refund transaction logged
    txs = client.get(f"/api/v1/treasury/transactions?policy_id={policy_id}").json()
    types = [t["tx_type"] for t in txs]
    assert "premium_payment" in types
    assert "policy_refund" in types


def test_duplicate_claim_prevention():
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1dupe",
        "type": "hurricane",
        "coverage": 3000.0,
        "threshold": 25.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    pol_id = p_res.json()["id"]

    payload = {
        "policy_id": pol_id,
        "oracle_data": {"wind_speed": 2800, "threshold": 2500},
        "payout_amount": 3000.0
    }
    # First submission: 201 Created
    first_res = client.post("/api/v1/claims/", json=payload)
    assert first_res.status_code == 201

    # Second submission: 409 Conflict
    second_res = client.post("/api/v1/claims/", json=payload)
    assert second_res.status_code == 409
    assert "already exists" in second_res.json()["detail"]


def test_claim_dispute():
    p_res = client.post("/api/v1/policies/", json={
        "wallet_address": "addr_test1dispute",
        "type": "hurricane",
        "coverage": 5000.0,
        "threshold": 30.0,
        "location_lat": 25.76,
        "location_lon": -80.19
    })
    pol_id = p_res.json()["id"]

    # Submit claim with below-threshold wind
    c_res = client.post("/api/v1/claims/", json={
        "policy_id": pol_id,
        "oracle_data": {"wind_speed": 2200, "threshold": 3000},
        "payout_amount": 5000.0
    })
    claim_id = c_res.json()["id"]

    # Reject claim
    client.post(f"/api/v1/claims/{claim_id}/process", json={"action": "reject"})
    assert client.get(f"/api/v1/claims/{claim_id}").json()["status"] == "rejected"

    # Dispute claim
    disp_res = client.post(f"/api/v1/claims/{claim_id}/dispute", json={
        "reason": "Adjacent airport METAR station reported gust of 32 m/s during eye wall passage.",
        "counter_telemetry_source": "NOAA_KMIA_METAR",
        "recorded_value": 32.4
    })
    assert disp_res.status_code == 200
    assert disp_res.json()["status"] == "disputed"


def test_risk_twin_simulation():
    payload = {
        "latitude": 25.76,
        "longitude": -80.19,
        "asset_value_ada": 100000.0,
        "coverage_limit_ada": 25000.0,
        "threshold_ms": 28.0,
        "iterations": 1000
    }
    res = client.post("/api/v1/climate/risk-twin/simulate", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "annual_trigger_probability_pct" in data
    assert "solvency_var_99_5_ada" in data
    assert "expected_annual_loss_ada" in data
    assert len(data["wind_gradient_profile_sample"]) == 6


def test_truth_engine_adjudication():
    payload = {
        "threshold_ms": 25.0,
        "observations": [
            {"source": "Open-Meteo/NOAA", "wind_speed": 26.2, "timestamp": 1730000000},
            {"source": "OpenWeatherMap", "wind_speed": 25.8, "timestamp": 1730000000},
            {"source": "NOAA_KMIA", "wind_speed": 26.5, "timestamp": 1730000000}
        ]
    }
    res = client.post("/api/v1/climate/truth-engine/adjudicate", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["consensus_status"] == "CONVERGED"
    assert data["is_triggered"] is True
    assert data["uncertainty_level"] == "LOW_UNCERTAINTY"
    assert data["confidence_score"] >= 0.85
    assert data["escalate_to_hitl"] is False


def test_burst_telemetry_ingestion():
    # First ingest
    payload = {
        "location_id": "sensor_mesh_miami_04",
        "wind_speed": 29.4,
        "timestamp": 1730000123
    }
    res1 = client.post("/api/v1/climate/telemetry/burst-ingest", json=payload)
    assert res1.status_code == 200
    assert res1.json()["status"] == "ACCEPTED"

    # Repeated ingest within deduplication window
    res2 = client.post("/api/v1/climate/telemetry/burst-ingest", json=payload)
    assert res2.status_code == 200
    assert res2.json()["status"] == "DEDUPLICATED"

    # Check pipeline stats
    stats_res = client.get("/api/v1/climate/telemetry/pipeline-stats")
    assert stats_res.status_code == 200
    assert stats_res.json()["ingestion_pipeline"]["total_ingested"] >= 1


def test_threats_endpoint():
    res = client.get("/api/v1/climate/threats")
    assert res.status_code == 200
    data = res.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert "corridor_id" in data[0]


def test_audit_logs_endpoint():
    res = client.get("/api/v1/audit-logs/?limit=10")
    assert res.status_code == 200
    logs = res.json()
    assert isinstance(logs, list)
    assert len(logs) > 0
    assert "event" in logs[0]
    assert "details" in logs[0]


def test_rate_limiter_headers():
    res = client.get("/api/v1/audit-logs/?limit=1")
    assert res.status_code == 200
    assert "x-ratelimit-limit" in res.headers
    assert "x-ratelimit-remaining" in res.headers


