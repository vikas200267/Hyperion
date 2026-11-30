// =============================================================================
// Hyperion Smart Contracts - Comprehensive Unit Tests
// Tests run automatically during `aiken check`
// =============================================================================

use aiken/collection/dict
use aiken/interval.{Finite, Interval, IntervalBound}
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets
use cardano/transaction.{InlineDatum, Input, NoDatum, Output, OutputReference, Transaction}
use phase3_types.{
  Phase3OracleRedeemer, phase3_get_wind_speed, phase3_verify_policy,
}
use treasury_types.{AssetClass, OracleDatum}
use insurance.{
  calculate_payout, verify_expiry, verify_owner_signature,
}
use treasury.{
  has_minimum_asset, has_valid_oracle_trigger, verify_no_leakage,
}

// -----------------------------------------------------------------------------
// Test 1: Payout Calculation Logic
// -----------------------------------------------------------------------------

test calculate_payout_at_threshold() {
  // At threshold: excess = 0, multiplier = 100%, payout = coverage
  let payout = calculate_payout(1000, 2500, 2500)
  payout == 1000
}

test calculate_payout_above_threshold_capped() {
  // Above threshold: excess = 2500, multiplier = 200%, capped at coverage
  let payout = calculate_payout(1000, 5000, 2500)
  payout == 1000
}

test calculate_payout_zero_threshold() {
  let payout = calculate_payout(500, 1000, 0)
  payout == 500
}

// -----------------------------------------------------------------------------
// Test 2: Owner Signature Verification
// -----------------------------------------------------------------------------

fn mock_transaction_with_signatories(signatories: List<ByteArray>) -> Transaction {
  Transaction {
    inputs: [],
    reference_inputs: [],
    outputs: [],
    fee: 0,
    mint: assets.zero,
    certificates: [],
    withdrawals: [],
    validity_range: interval.everything,
    extra_signatories: signatories,
    redeemers: [],
    datums: dict.empty,
    id: #"0000000000000000000000000000000000000000000000000000000000000000",
    votes: [],
    proposal_procedures: [],
    current_treasury_amount: None,
    treasury_donation: None,
  }
}

test verify_owner_signature_success() {
  let owner = #"beefcafe"
  let tx = mock_transaction_with_signatories([#"deadbeef", owner])
  verify_owner_signature(tx, owner)
}

test verify_owner_signature_failure() {
  let owner = #"beefcafe"
  let tx = mock_transaction_with_signatories([#"deadbeef"])
  !verify_owner_signature(tx, owner)
}

// -----------------------------------------------------------------------------
// Test 3: Expiry Verification
// -----------------------------------------------------------------------------

fn mock_transaction_with_upper_bound(slot: Int) -> Transaction {
  let upper = IntervalBound { bound_type: Finite(slot), is_inclusive: True }
  let range = Interval { lower_bound: interval.everything.lower_bound, upper_bound: upper }
  Transaction {
    inputs: [],
    reference_inputs: [],
    outputs: [],
    fee: 0,
    mint: assets.zero,
    certificates: [],
    withdrawals: [],
    validity_range: range,
    extra_signatories: [],
    redeemers: [],
    datums: dict.empty,
    id: #"0000000000000000000000000000000000000000000000000000000000000000",
    votes: [],
    proposal_procedures: [],
    current_treasury_amount: None,
    treasury_donation: None,
  }
}

test verify_expiry_slot_reached() {
  let tx = mock_transaction_with_upper_bound(1500)
  verify_expiry(tx, 1000)
}

test verify_expiry_slot_not_reached() {
  let tx = mock_transaction_with_upper_bound(800)
  !verify_expiry(tx, 1000)
}

// -----------------------------------------------------------------------------
// Test 4: Phase 3 Oracle Helpers
// -----------------------------------------------------------------------------

test phase3_helpers() {
  let redeemer = Phase3OracleRedeemer {
    wind_speed: 3500,
    measurement_time: 1700000000000,
    nonce: 42,
    policy_id: #"aabbccdd",
    location_id: #"3344",
    signature: #"00",
  }

  let wind = phase3_get_wind_speed(redeemer)
  let policy_matches = phase3_verify_policy(redeemer, #"aabbccdd")
  let policy_mismatch = phase3_verify_policy(redeemer, #"00112233")

  wind == 3500 && policy_matches && !policy_mismatch
}

// -----------------------------------------------------------------------------
// Test 5: Treasury Asset Minimum
// -----------------------------------------------------------------------------

test has_minimum_asset_lovelace() {
  let val = assets.from_lovelace(5000000)
  let asset = AssetClass { policy_id: #"", asset_name: #"" }
  has_minimum_asset(val, asset, 5000000) && !has_minimum_asset(val, asset, 6000000)
}

// -----------------------------------------------------------------------------
// Test 6: Value Conservation (No Leakage)
// -----------------------------------------------------------------------------

test verify_no_leakage_conservation() {
  let addr = Address {
    payment_credential: VerificationKey(#"1111"),
    stake_credential: None,
  }
  let other_addr = Address {
    payment_credential: VerificationKey(#"2222"),
    stake_credential: None,
  }
  let asset = AssetClass { policy_id: #"", asset_name: #"" }

  let mock_input = Input {
    output_reference: OutputReference {
      transaction_id: #"0000000000000000000000000000000000000000000000000000000000000000",
      output_index: 0,
    },
    output: Output {
      address: addr,
      value: assets.from_lovelace(10000000),
      datum: NoDatum,
      reference_script: None,
    },
  }

  // 4,000,000 paid out, 6,000,000 returned to script -> no leakage
  let continuing_output = Output {
    address: addr,
    value: assets.from_lovelace(6000000),
    datum: NoDatum,
    reference_script: None,
  }
  let payout_output = Output {
    address: other_addr,
    value: assets.from_lovelace(4000000),
    datum: NoDatum,
    reference_script: None,
  }

  verify_no_leakage(
    [mock_input],
    [continuing_output, payout_output],
    addr,
    asset,
    4000000,
  )
}

// -----------------------------------------------------------------------------
// Test 7: Treasury Oracle Trigger Freshness (Anti-Replay)
// -----------------------------------------------------------------------------

fn mock_oracle_ref_input(
  oracle_hash: ByteArray,
  policy_id: ByteArray,
  timestamp: Int,
  max_age_ms: Int,
) -> Input {
  let datum = OracleDatum { policy_id, trigger: True, timestamp, max_age_ms }
  Input {
    output_reference: OutputReference {
      transaction_id: #"0000000000000000000000000000000000000000000000000000000000000001",
      output_index: 0,
    },
    output: Output {
      address: Address { payment_credential: Script(oracle_hash), stake_credential: None },
      value: assets.from_lovelace(2000000),
      datum: InlineDatum(datum),
      reference_script: None,
    },
  }
}

test oracle_trigger_fresh_succeeds() {
  let oracle_hash = #"abcd"
  let pid = #"1234"
  let ref_in = mock_oracle_ref_input(oracle_hash, pid, 1000, 500)
  let tx = mock_transaction_with_upper_bound(1400)
  has_valid_oracle_trigger(oracle_hash, [ref_in], pid, tx)
}

test oracle_trigger_stale_rejected() {
  let oracle_hash = #"abcd"
  let pid = #"1234"
  let ref_in = mock_oracle_ref_input(oracle_hash, pid, 1000, 500)
  let tx = mock_transaction_with_upper_bound(2000)
  !has_valid_oracle_trigger(oracle_hash, [ref_in], pid, tx)
}
