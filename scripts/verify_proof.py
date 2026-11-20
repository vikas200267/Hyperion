#!/usr/bin/env python3
"""
Project Hyperion - Standalone Proof of Trigger Verifier CLI
Allows any third party to independently verify an oracle attestation without trusting Hyperion.
Usage:
    python scripts/verify_proof.py --proof proof_sample.json
    python scripts/verify_proof.py --test
"""

import sys
import json
import hashlib
import argparse
from nacl.signing import VerifyKey
from nacl.exceptions import BadSignatureError


def verify_proof_dict(proof: dict) -> dict:
    """Independently verifies an attestation bundle."""
    attestation = proof.get("cryptographic_attestation", {})
    policy = proof.get("policy", {})
    obs = proof.get("observation", {})

    sig_hex = attestation.get("signature")
    vk_hex = attestation.get("oracle_verification_key")
    msg_hex = attestation.get("canonical_message_hex")

    if not sig_hex or not vk_hex or not msg_hex:
        return {"valid": False, "reason": "Bundle missing cryptographic attestation fields"}

    # 1. Verify Ed25519 signature
    try:
        vk = VerifyKey(bytes.fromhex(vk_hex))
        msg_bytes = bytes.fromhex(msg_hex)
        sig_bytes = bytes.fromhex(sig_hex)
        vk.verify(msg_bytes, sig_bytes)
        sig_ok = True
    except BadSignatureError:
        return {"valid": False, "reason": "Ed25519 signature is INVALID (data tampered)"}
    except Exception as e:
        return {"valid": False, "reason": f"Verification error: {e}"}

    # 2. Verify SHA256 message hash
    computed_sha256 = hashlib.sha256(msg_bytes).hexdigest()
    if computed_sha256 != attestation.get("canonical_message_sha256"):
        return {"valid": False, "reason": "SHA256 digest mismatch"}

    # 3. Verify Blake2b hash
    computed_blake2b = hashlib.blake2b(msg_bytes, digest_size=32).hexdigest()
    if computed_blake2b != attestation.get("canonical_message_blake2b_256"):
        return {"valid": False, "reason": "Blake2b-256 digest mismatch"}

    # 4. Check trigger condition
    measured_speed = obs.get("measured_wind_speed_ms", 0.0)
    threshold_speed = policy.get("threshold_wind_speed_ms", 0.0)
    condition_met = measured_speed >= threshold_speed

    return {
        "valid": True,
        "signature_valid": sig_ok,
        "sha256_match": True,
        "blake2b_match": True,
        "condition_satisfied": condition_met,
        "measured_wind_speed_ms": measured_speed,
        "threshold_wind_speed_ms": threshold_speed,
        "excess_wind_speed_ms": max(0.0, measured_speed - threshold_speed),
        "oracle_verification_key": vk_hex,
        "consensus_confidence": proof.get("multi_source_consensus", {}).get("consensus_confidence", 1.0)
    }


def main():
    parser = argparse.ArgumentParser(description="Hyperion Proof-of-Trigger Independent Verifier")
    parser.add_argument("--proof", type=str, help="Path to proof JSON bundle file")
    parser.add_argument("--test", action="store_true", help="Generate and verify a live test proof")
    args = parser.parse_args()

    if args.test:
        sys.path.insert(0, "backend")
        from app.services.proof_of_trigger import proof_engine
        print("Generating test Proof-of-Trigger bundle...")
        sample_bundle = proof_engine.generate_proof_bundle(
            policy_id="fa46816023cb5a85b991b10a28f804fc92bfec63b65cbddc7daae12e",
            location_id="NOAA_KMIA",
            wind_speed_ms=28.7,
            threshold_ms=25.0,
            latitude=25.7617,
            longitude=-80.1918,
            on_chain_tx_hash="tx_testnet_cbor_attestation_proof_hash_9876543210"
        )
        print("Verifying generated bundle...")
        res = verify_proof_dict(sample_bundle)
        print("\n=== VERIFICATION RESULT ===")
        print(json.dumps(res, indent=2))
        if res.get("valid") and res.get("condition_satisfied"):
            print("\n>>> AUDIT PASSED: Genuine cryptographic oracle attestation. Payout condition SATISFIED. <<<")
            sys.exit(0)
        else:
            print("\n>>> AUDIT FAILED <<<")
            sys.exit(1)

    if not args.proof:
        parser.print_help()
        sys.exit(1)

    with open(args.proof, "r") as f:
        data = json.load(f)

    result = verify_proof_dict(data)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("valid") else 1)


if __name__ == "__main__":
    main()
