// ═══════════════════════════════════════════════════════════════════════════
// PROJECT HYPERION - PHASE 3: ORACLE VALIDATOR (PRODUCTION READY)
// ═══════════════════════════════════════════════════════════════════════════
// AI-Powered Parametric Insurance Protocol on Cardano
// Module: phase3_oracle.ak
// Phase: 3 of 12
// Purpose: Truth/Oracle - Verify signed weather data and trigger payouts
// Status: ✅ PRODUCTION READY | ✅ REAL-TIME | ✅ MERGE-SAFE
// ═══════════════════════════════════════════════════════════════════════════

use aiken/builtin
use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Script}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}
use phase3_types.{
  Phase3OracleDatum, Phase3OracleRedeemer, phase3_build_message,
}

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 3: HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/// Get the script's own script hash from the transaction inputs
fn phase3_get_own_address(
  inputs: List<Input>,
  own_ref: OutputReference,
) -> ByteArray {
  expect Some(input) =
    list.find(inputs, fn(i) { i.output_reference == own_ref })

  when input.output.address.payment_credential is {
    Script(hash) -> hash
    _ -> fail @"Phase 3: Expected script credential"
  }
}

/// Verify continuing output with updated nonce AND thread NFT preservation
fn phase3_verify_continuation(
  inputs: List<Input>,
  outputs: List<Output>,
  own_script_hash: ByteArray,
  own_ref: OutputReference,
  datum: Phase3OracleDatum,
  new_nonce: Int,
) -> Bool {
  // --- Thread NFT: verify input carries the singleton token ---
  expect Some(own_input) =
    list.find(inputs, fn(i) { i.output_reference == own_ref })
  let input_nft_qty =
    assets.quantity_of(
      own_input.output.value,
      datum.thread_nft_policy,
      datum.thread_nft_name,
    )
  expect input_nft_qty == 1

  // Find output going back to this script
  expect Some(continuing) =
    list.find(
      outputs,
      fn(output) {
        when output.address.payment_credential is {
          Script(hash) -> hash == own_script_hash
          _ -> False
        }
      },
    )

  // --- Thread NFT: verify continuing output carries same singleton token ---
  let output_nft_qty =
    assets.quantity_of(
      continuing.value,
      datum.thread_nft_policy,
      datum.thread_nft_name,
    )
  expect output_nft_qty == 1

  // --- Value conservation: continuing output must hold at least input value ---
  expect assets.lovelace_of(continuing.value) >= assets.lovelace_of(own_input.output.value)

  // Verify datum is inline and updated correctly
  expect InlineDatum(data) = continuing.datum
  expect updated: Phase3OracleDatum = data

  // Check nonce updated, other fields preserved (including thread NFT fields)
  updated.last_nonce == new_nonce && updated.oracle_vk == datum.oracle_vk && updated.threshold_wind_speed == datum.threshold_wind_speed && updated.max_age_ms == datum.max_age_ms && updated.location_id == datum.location_id && updated.thread_nft_policy == datum.thread_nft_policy && updated.thread_nft_name == datum.thread_nft_name
}

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 3: MAIN VALIDATOR
// ═══════════════════════════════════════════════════════════════════════════

validator phase3_oracle {
  spend(
    datum_opt: Option<Phase3OracleDatum>,
    red: Phase3OracleRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) -> Bool {
    // ─────────────────────────────────────────────────────────────────────
    // EXTRACT DATUM
    // ─────────────────────────────────────────────────────────────────────
    expect Some(datum) = datum_opt

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 1: Ed25519 Signature Verification
    // ─────────────────────────────────────────────────────────────────────
    let message = phase3_build_message(red)
    let sig_valid =
      builtin.verify_ed25519_signature(datum.oracle_vk, message, red.signature)
    expect sig_valid

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 2: Location Binding (Prevents cross-region attacks)
    // ─────────────────────────────────────────────────────────────────────
    expect red.location_id == datum.location_id

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 3: Parametric Condition (Wind speed threshold)
    // ─────────────────────────────────────────────────────────────────────
    expect red.wind_speed >= datum.threshold_wind_speed

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 4: Data Freshness (Prevent stale measurements)
    // ─────────────────────────────────────────────────────────────────────

    // Get transaction upper validity bound
    expect Finite(tx_upper) = tx.validity_range.upper_bound.bound_type

    // Measurement must not be in future
    expect red.measurement_time <= tx_upper

    // Measurement must be within freshness window
    let age_ms = tx_upper - red.measurement_time
    expect age_ms >= 0
    expect age_ms <= datum.max_age_ms

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 5: Replay Protection (Nonce must strictly increase)
    // ─────────────────────────────────────────────────────────────────────
    expect red.nonce > datum.last_nonce

    // ─────────────────────────────────────────────────────────────────────
    // CHECK 6: State Update (Continuing output must update nonce)
    // ─────────────────────────────────────────────────────────────────────
    let own_hash = phase3_get_own_address(tx.inputs, own_ref)
    expect phase3_verify_continuation(tx.inputs, tx.outputs, own_hash, own_ref, datum, red.nonce)

    // All checks passed - oracle trigger is valid
    True
  }

  else(_) {
    fail @"Phase 3: Only spend purpose supported"
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// PHASE 3: INTEGRATION EXPORTS (For other phases to import)
// ═══════════════════════════════════════════════════════════════════════════

/// Check if oracle was triggered in this transaction
pub fn phase3_oracle_triggered(
  oracle_input_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  phase3_types.phase3_oracle_triggered(oracle_input_ref, tx)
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

/// Extract full oracle datum (for advanced use cases)
pub fn phase3_extract_datum(
  datum_opt: Option<Phase3OracleDatum>,
) -> Phase3OracleDatum {
  expect Some(datum) = datum_opt
  datum
}
