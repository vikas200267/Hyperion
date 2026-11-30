"""
Project Hyperion - Cardano Preprod Blockchain Service
Real-time Blockfrost Preprod integration for transaction verification,
CBOR submission, live treasury TVL queries, and Plutus V3 blueprint hashes.
"""

import json
import logging
from pathlib import Path
from typing import Any, Dict, Optional
import aiohttp

from app.config import settings

logger = logging.getLogger("hyperion.services.cardano")

BLOCKFROST_PREPROD_URL = "https://cardano-preprod.blockfrost.io/api/v0"
_PLUTUS_JSON_PATH = Path(__file__).resolve().parents[3] / "contracts" / "plutus.json"


def load_validator_hashes() -> Dict[str, str]:
    """Load compiled Plutus V3 validator hashes from contracts/plutus.json."""
    try:
        if _PLUTUS_JSON_PATH.exists():
            data = json.loads(_PLUTUS_JSON_PATH.read_text(encoding="utf-8"))
            return {
                v["title"]: v["hash"]
                for v in data.get("validators", [])
                if "title" in v and "hash" in v
            }
    except Exception as e:
        logger.warning(f"Could not load plutus.json: {e}")
    return {}


class CardanoPreprodService:
    """Blockfrost Preprod client with honest unconfigured fallback."""

    def __init__(self):
        self.base_url = BLOCKFROST_PREPROD_URL
        self.validator_hashes = load_validator_hashes()

    @property
    def is_configured(self) -> bool:
        return bool(settings.BLOCKFROST_API_KEY and settings.BLOCKFROST_API_KEY.strip())

    def _headers(self) -> Dict[str, str]:
        return {"project_id": settings.BLOCKFROST_API_KEY}

    async def verify_transaction(self, tx_hash: str) -> Dict[str, Any]:
        """Verify a transaction hash on Cardano Preprod via Blockfrost."""
        if not self.is_configured:
            return {
                "tx_hash": tx_hash,
                "verified": False,
                "status": "unverified_no_blockfrost_key",
            }

        try:
            timeout = aiohttp.ClientTimeout(total=6.0)
            async with aiohttp.ClientSession(timeout=timeout, headers=self._headers()) as session:
                async with session.get(f"{self.base_url}/txs/{tx_hash}") as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        return {
                            "tx_hash": tx_hash,
                            "verified": True,
                            "status": "confirmed",
                            "block": data.get("block"),
                            "block_height": data.get("block_height"),
                            "slot": data.get("slot"),
                            "fees_lovelace": int(data.get("fees", 0)),
                        }
                    if resp.status == 404:
                        return {"tx_hash": tx_hash, "verified": False, "status": "not_found"}
                    return {"tx_hash": tx_hash, "verified": False, "status": f"http_{resp.status}"}
        except Exception as e:
            logger.warning(f"Blockfrost tx verify failed for {tx_hash}: {e}")
            return {"tx_hash": tx_hash, "verified": False, "status": "error", "detail": str(e)}

    async def get_address_balance_ada(self, address: str) -> Optional[float]:
        """Fetch live ADA balance for a Cardano Preprod address."""
        if not self.is_configured or not address or address.endswith("..."):
            return None
        try:
            timeout = aiohttp.ClientTimeout(total=6.0)
            async with aiohttp.ClientSession(timeout=timeout, headers=self._headers()) as session:
                async with session.get(f"{self.base_url}/addresses/{address}") as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        lovelace = sum(
                            int(a["quantity"])
                            for a in data.get("amount", [])
                            if a.get("unit") == "lovelace"
                        )
                        return round(lovelace / 1_000_000, 6)
        except Exception as e:
            logger.warning(f"Blockfrost address balance failed for {address}: {e}")
        return None

    async def submit_cbor_tx(self, cbor_hex: str) -> Dict[str, Any]:
        """Submit a signed Cardano transaction CBOR payload to Preprod."""
        if not self.is_configured:
            return {"submitted": False, "status": "unconfigured_no_blockfrost_key"}
        try:
            cbor_bytes = bytes.fromhex(cbor_hex.strip())
            timeout = aiohttp.ClientTimeout(total=10.0)
            headers = {**self._headers(), "Content-Type": "application/cbor"}
            async with aiohttp.ClientSession(timeout=timeout, headers=headers) as session:
                async with session.post(f"{self.base_url}/tx/submit", data=cbor_bytes) as resp:
                    text = await resp.text()
                    if resp.status == 200:
                        tx_hash = text.strip().strip('"')
                        return {"submitted": True, "tx_hash": tx_hash, "status": "submitted"}
                    return {"submitted": False, "status": f"http_{resp.status}", "detail": text}
        except Exception as e:
            logger.warning(f"Blockfrost tx submit failed: {e}")
            return {"submitted": False, "status": "error", "detail": str(e)}


cardano_service = CardanoPreprodService()
