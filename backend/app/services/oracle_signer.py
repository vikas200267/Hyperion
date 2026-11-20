"""
Project Hyperion - Phase 3 & 6 Oracle Signer Service
Generates and verifies Ed25519 cryptographic signatures for on-chain Cardano Plutus/Aiken oracle validation.
Canonical message encoding strictly matches phase3_oracle_validator.ak.
"""

import logging
from typing import Union, Tuple
import cbor2
from nacl.signing import SigningKey, VerifyKey
from nacl.encoding import HexEncoder
from app.config import settings

logger = logging.getLogger("hyperion.services.oracle_signer")


class OracleSigner:
    """
    Ed25519 signer producing signatures verifiable by the Aiken phase3_oracle validator.
    """

    def __init__(self, signing_key_hex: str = None):
        sk_hex = signing_key_hex or settings.CARDANO_SK_HEX
        try:
            # If provided 64 hex chars (32 bytes seed)
            if len(sk_hex) == 64:
                seed_bytes = bytes.fromhex(sk_hex)
                self.signing_key = SigningKey(seed_bytes)
            elif len(sk_hex) == 128:
                # 64 bytes keypair
                self.signing_key = SigningKey(bytes.fromhex(sk_hex)[:32])
            else:
                # Default fallback deterministic seed
                logger.warning("Invalid CARDANO_SK_HEX length; initializing with dev fallback key")
                self.signing_key = SigningKey(b"\x01" * 32)
        except Exception as e:
            logger.error(f"Failed to load signing key: {e}. Using dev fallback.")
            self.signing_key = SigningKey(b"\x01" * 32)

        self.verify_key = self.signing_key.verify_key
        logger.info(f"OracleSigner ready with public key: {self.get_public_key_hex()[:16]}...")

    def get_public_key_hex(self) -> str:
        """Returns 32-byte public key as 64-char hex string."""
        return self.verify_key.encode(encoder=HexEncoder).decode("utf-8")

    def build_canonical_message(
        self,
        policy_id: Union[str, bytes],
        location_id: Union[str, bytes],
        wind_speed: int,
        timestamp: int,
        nonce: int
    ) -> bytes:
        """
        Builds the canonical message matching phase3_build_message() in Aiken exactly:
        HYPERION_ORACLE_V1 | policy_id | location_id | cbor(wind_speed) | cbor(timestamp) | cbor(nonce)
        """
        # Ensure policy_id is bytes
        if isinstance(policy_id, str):
            try:
                policy_bytes = bytes.fromhex(policy_id)
            except ValueError:
                policy_bytes = policy_id.encode("utf-8")
        else:
            policy_bytes = policy_id

        # Ensure location_id is bytes
        if isinstance(location_id, str):
            location_bytes = location_id.encode("utf-8")
        else:
            location_bytes = location_id

        # Build payload with exact delimiters
        msg = b"HYPERION_ORACLE_V1|"
        msg += policy_bytes
        msg += b"|"
        msg += location_bytes
        msg += b"|"
        msg += cbor2.dumps(wind_speed)
        msg += b"|"
        msg += cbor2.dumps(timestamp)
        msg += b"|"
        msg += cbor2.dumps(nonce)

        return msg

    def sign(
        self,
        policy_id: Union[str, bytes],
        location_id: Union[str, bytes],
        wind_speed: int,
        timestamp: int,
        nonce: int
    ) -> Tuple[str, bytes]:
        """
        Signs the canonical message using Ed25519.
        Returns:
            Tuple of (signature_hex: str, canonical_message: bytes)
        """
        message = self.build_canonical_message(
            policy_id=policy_id,
            location_id=location_id,
            wind_speed=wind_speed,
            timestamp=timestamp,
            nonce=nonce
        )
        signed = self.signing_key.sign(message)
        sig_hex = signed.signature.hex()
        return sig_hex, message

    def verify(
        self,
        signature_hex: str,
        policy_id: Union[str, bytes],
        location_id: Union[str, bytes],
        wind_speed: int,
        timestamp: int,
        nonce: int,
        verify_key_hex: str = None
    ) -> bool:
        """
        Verifies an Ed25519 signature against canonical message.
        """
        try:
            vk = VerifyKey(bytes.fromhex(verify_key_hex)) if verify_key_hex else self.verify_key
            message = self.build_canonical_message(
                policy_id=policy_id,
                location_id=location_id,
                wind_speed=wind_speed,
                timestamp=timestamp,
                nonce=nonce
            )
            sig_bytes = bytes.fromhex(signature_hex)
            vk.verify(message, sig_bytes)
            return True
        except Exception as e:
            logger.warning(f"Signature verification failed: {e}")
            return False


oracle_signer = OracleSigner()
