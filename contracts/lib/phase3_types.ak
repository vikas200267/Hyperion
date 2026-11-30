// ═══════════════════════════════════════════════════════════════════════════
// PROJECT HYPERION - PHASE 3: SHARED TYPE DEFINITIONS & ORACLE UTILITIES
// ═══════════════════════════════════════════════════════════════════════════
// Modular type exports and helpers for Phase 3 Oracle Validator
// Import with:
//   use hyperion/contracts/phase3_types.{Phase3OracleDatum, Phase3OracleRedeemer}
// ═══════════════════════════════════════════════════════════════════════════

use aiken/builtin
use aiken/collection/list
use aiken/primitive/bytearray
use cardano/transaction.{OutputReference, Transaction}

/// Phase 3 Datum - Oracle configuration and state
pub type Phase3OracleDatum {
  oracle_vk: ByteArray,              // Ed25519 public key (32 bytes)
  threshold_wind_speed: Int,          // Threshold in m/s × 100 (e.g., 2500 = 25.0 m/s)
  max_age_ms: Int,                    // Maximum data age (milliseconds)
  last_nonce: Int,                    // Replay protection counter
  location_id: ByteArray,             // Geographic binding
  thread_nft_policy: ByteArray,      // Singleton NFT minting policy (28 bytes)
  thread_nft_name: ByteArray,        // Singleton NFT asset name
}

/// Phase 3 Redeemer - Oracle data submission
pub type Phase3OracleRedeemer {
  wind_speed: Int,                    // Measured wind speed (m/s × 100)
  measurement_time: Int,              // POSIX timestamp (milliseconds)
  nonce: Int,                         // Unique nonce (must exceed last_nonce)
  policy_id: ByteArray,               // Insurance policy identifier (28 bytes)
  location_id: ByteArray,             // Must match datum location_id
  signature: ByteArray,               // Ed25519 signature (64 bytes)
}

/// Canonical message builder for Ed25519 oracle signature
/// Off-chain agents MUST replicate this exact format before signing
pub fn phase3_build_message(red: Phase3OracleRedeemer) -> ByteArray {
  let prefix = "HYPERION_ORACLE_V1|"
  let wind_bytes = builtin.serialise_data(red.wind_speed)
  let time_bytes = builtin.serialise_data(red.measurement_time)
  let nonce_bytes = builtin.serialise_data(red.nonce)

  prefix
    |> bytearray.concat(red.policy_id)
    |> bytearray.concat("|")
    |> bytearray.concat(red.location_id)
    |> bytearray.concat("|")
    |> bytearray.concat(wind_bytes)
    |> bytearray.concat("|")
    |> bytearray.concat(time_bytes)
    |> bytearray.concat("|")
    |> bytearray.concat(nonce_bytes)
}

/// Check if oracle was triggered in this transaction
/// Verifies the oracle reference UTxO is consumed in transaction inputs
pub fn phase3_oracle_triggered(
  oracle_input_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  list.any(
    tx.inputs,
    fn(input) { input.output_reference == oracle_input_ref },
  )
}

/// Extract wind speed from oracle redeemer
pub fn phase3_get_wind_speed(red: Phase3OracleRedeemer) -> Int {
  red.wind_speed
}

/// Extract measurement timestamp from oracle redeemer
pub fn phase3_get_timestamp(red: Phase3OracleRedeemer) -> Int {
  red.measurement_time
}

/// Verify policy ID matches oracle trigger
pub fn phase3_verify_policy(
  red: Phase3OracleRedeemer,
  expected_policy: ByteArray,
) -> Bool {
  red.policy_id == expected_policy
}

/// Extract full oracle datum
pub fn phase3_extract_datum(
  datum_opt: Option<Phase3OracleDatum>,
) -> Phase3OracleDatum {
  expect Some(datum) = datum_opt
  datum
}
