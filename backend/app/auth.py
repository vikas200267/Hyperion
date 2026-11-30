"""
Project Hyperion - Authentication & CIP-8 Wallet Signature Verification
Provides constant-time admin API key checks and Cardano CIP-8 COSE_Sign1 verification.
"""

import hmac
import secrets
import time
import cbor2
from typing import Optional
from fastapi import APIRouter, Header, HTTPException, status
from nacl.signing import VerifyKey
from pydantic import BaseModel, Field

from app.config import settings

router = APIRouter()

# Short-lived nonces for CIP-8 wallet login challenges (nonce -> expires_at)
_CHALLENGES: dict[str, float] = {}
_CHALLENGE_TTL_SECONDS = 300


def require_admin_key(x_admin_key: Optional[str] = Header(None, alias="X-Admin-Key")) -> str:
    """Validate privileged admin/oracle API key in constant time."""
    if not x_admin_key or not hmac.compare_digest(x_admin_key, settings.ADMIN_API_KEY):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-Admin-Key",
        )
    return x_admin_key


def verify_cip8_signature(signature_hex: str, key_hex: str, expected_message: bytes) -> bool:
    """
    Verify a Cardano CIP-8 COSE_Sign1 signature against a COSE_Key public key.
    Also accepts raw 64-byte Ed25519 signature + 32-byte public key hex for testing/CLI.
    """
    try:
        sig_raw = bytes.fromhex(signature_hex)
        key_raw = bytes.fromhex(key_hex)

        # Raw Ed25519 fast-path (32-byte vk, 64-byte sig)
        if len(key_raw) == 32 and len(sig_raw) == 64:
            VerifyKey(key_raw).verify(expected_message, sig_raw)
            return True

        # Standard CIP-8 COSE_Key (CBOR map with -2: Ed25519 x-coordinate)
        cose_key = cbor2.loads(key_raw)
        if not isinstance(cose_key, dict) or -2 not in cose_key:
            return False
        pub_bytes = cose_key[-2]

        # Standard CIP-8 COSE_Sign1: [protected, unprotected, payload, signature]
        cose_sign1 = cbor2.loads(sig_raw)
        if not isinstance(cose_sign1, list) or len(cose_sign1) != 4:
            return False
        protected, _unprotected, payload, sig = cose_sign1
        if payload is not None and payload != expected_message:
            return False

        # Sig_structure = ["Signature1", body_protected, external_aad, payload]
        sig_structure = cbor2.dumps(["Signature1", protected, b"", expected_message])
        VerifyKey(pub_bytes).verify(sig_structure, sig)
        return True
    except Exception:
        return False


class ChallengeRequest(BaseModel):
    address: str = Field(..., min_length=10, description="Cardano bech32 or hex address")


class VerifyChallengeRequest(BaseModel):
    address: str = Field(..., min_length=10)
    nonce: str = Field(..., min_length=16)
    signature: str = Field(..., description="CIP-8 COSE_Sign1 hex or raw Ed25519 signature hex")
    key: str = Field(..., description="CIP-8 COSE_Key hex or raw 32-byte Ed25519 public key hex")


@router.post("/challenge")
def create_auth_challenge(req: ChallengeRequest):
    """Issue a one-time CIP-8 signing challenge for wallet authentication."""
    now = time.monotonic()
    # Evict expired challenges
    for k in [k for k, exp in _CHALLENGES.items() if exp < now]:
        del _CHALLENGES[k]

    nonce = secrets.token_hex(16)
    _CHALLENGES[nonce] = now + _CHALLENGE_TTL_SECONDS
    message = f"Hyperion Auth|{req.address}|{nonce}"
    return {"nonce": nonce, "message": message, "expires_in_seconds": _CHALLENGE_TTL_SECONDS}


@router.post("/verify")
def verify_auth_challenge(req: VerifyChallengeRequest):
    """Verify a signed CIP-8 challenge and confirm wallet ownership."""
    exp = _CHALLENGES.get(req.nonce)
    if exp is None or exp < time.monotonic():
        _CHALLENGES.pop(req.nonce, None)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Challenge expired or unknown")

    expected_message = f"Hyperion Auth|{req.address}|{req.nonce}".encode("utf-8")
    if not verify_cip8_signature(req.signature, req.key, expected_message):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid CIP-8 signature")

    # Single-use nonce
    _CHALLENGES.pop(req.nonce, None)
    return {"authenticated": True, "address": req.address}
