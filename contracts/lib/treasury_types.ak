// ═══════════════════════════════════════════════════════════════════════════
// PROJECT HYPERION - PHASE 2: TREASURY TYPE DEFINITIONS
// ═══════════════════════════════════════════════════════════════════════════
// Shared types for Treasury Vault integration
// Import with:
//   use hyperion/contracts/treasury_types.{AssetClass, TreasuryDatum, TreasuryRedeemer, OracleDatum}
// ═══════════════════════════════════════════════════════════════════════════

/// AssetClass - Identifies a specific Cardano native asset
/// policy_id: Minting policy hash (28 bytes for native assets, empty for ADA)
/// asset_name: Token name (can be empty for policy-only tokens or ADA)
pub type AssetClass {
  policy_id: ByteArray,
  asset_name: ByteArray,
}

/// TreasuryDatum - State stored at Treasury UTxO
/// Locks funds for a specific insurance policy until oracle triggers payout
pub type TreasuryDatum {
  policy_id: ByteArray,           // Insurance policy NFT ID (links to Phase 1)
  payout_asset: AssetClass,       // Asset to pay out (e.g., ADA or stablecoin)
  payout_amount: Int,             // Amount in lovelaces or token units
  treasury_owner: ByteArray,      // Protocol admin (for emergency recovery & cancellation)
}

/// TreasuryRedeemer - Actions for Treasury operations
pub type TreasuryRedeemer {
  action: ByteArray,              // "PAYOUT", "CANCEL", "REFUND"
}

/// OracleDatum - Oracle state (Phase 3 integration)
/// Stored in reference input UTxOs to signal parametric payout trigger
pub type OracleDatum {
  policy_id: ByteArray,           // Must match TreasuryDatum.policy_id
  trigger: Bool,                  // True when payout conditions met
  timestamp: Int,                 // POSIX time of oracle update (ms)
  max_age_ms: Int,                // Max age for freshness — must match Phase3 config
}
