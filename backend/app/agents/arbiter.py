"""
Project Hyperion - Agent 3: Arbiter Agent
Responsible for final trigger adjudication, cryptographic signing, and on-chain payload construction.
"""

import time
import logging
from typing import Dict, Any, Optional
from app.services.oracle_signer import oracle_signer

logger = logging.getLogger("hyperion.agents.arbiter")


class ArbiterAgent:
    """
    Arbiter Agent:
    - Compares validated observation with parametric threshold
    - Decides whether policy criteria are satisfied
    - Cryptographically signs the oracle message using Ed25519
    """

    def __init__(self):
        self.name = "Arbiter"
        self.role = "Authoritative Oracle Decision Maker"
        self._nonce_counter = int(time.time())

    def _next_nonce(self) -> int:
        self._nonce_counter += 1
        return self._nonce_counter

    async def adjudicate(
        self,
        policy_id: str,
        location_id: str,
        threshold_wind_speed: int,  # in m/s * 100
        audit_result: Dict[str, Any],
        observation: Dict[str, Any],
        nonce_override: Optional[int] = None
    ) -> Dict[str, Any]:
        """
        Adjudicates claim trigger conditions and produces signed oracle package.
        """
        confirmed_wind_speed_int = audit_result.get("confirmed_wind_speed_int", 0)
        validated = audit_result.get("validated", False)
        confidence = audit_result.get("confidence", 0.0)

        # Decision rule: Must be validated and meet or exceed threshold
        trigger = validated and (confirmed_wind_speed_int >= threshold_wind_speed)
        
        measurement_time = observation.get("timestamp", int(time.time() * 1000))
        nonce = nonce_override if nonce_override is not None else self._next_nonce()

        # Sign oracle payload
        signature_hex, canonical_message = oracle_signer.sign(
            policy_id=policy_id,
            location_id=location_id,
            wind_speed=confirmed_wind_speed_int,
            timestamp=measurement_time,
            nonce=nonce
        )

        reasoning = (
            f"Parametric trigger check for policy {policy_id[:8]}... at {location_id}: "
            f"Measured wind {confirmed_wind_speed_int / 100:.2f} m/s vs threshold {threshold_wind_speed / 100:.2f} m/s. "
            f"Audit status: {audit_result.get('status')}. Result: {'TRIGGERED' if trigger else 'NOT_TRIGGERED'}."
        )

        logger.info(f"[{self.name}] {reasoning}")

        return {
            "policy_id": policy_id,
            "location_id": location_id,
            "wind_speed": confirmed_wind_speed_int,
            "measurement_time": measurement_time,
            "nonce": nonce,
            "signature": signature_hex,
            "trigger": trigger,
            "confidence": confidence,
            "threshold": threshold_wind_speed,
            "reasoning": reasoning,
            "sources": {
                "primary": observation.get("source"),
                "auditor_status": audit_result.get("status")
            },
            "timestamp": measurement_time,
            "arbiter_vk": oracle_signer.get_public_key_hex()
        }


arbiter_agent = ArbiterAgent()
