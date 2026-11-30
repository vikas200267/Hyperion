// ============================================================================
// PROJECT HYPERION - PHASE 2: TREASURY / ESCROW VAULT VALIDATOR
// ============================================================================
//
// Purpose: Holds user premiums in a secure vault and releases payouts ONLY when
//          a valid Oracle trigger (Phase 3) is present via reference input (CIP-31).
//
// Security Hardened:
// - Configurable oracle_script_hash passed as validator parameter
// - Strict value conservation (no_leakage verification)
// - Fixed find_script_input using own_ref OutputReference (Aiken v1.1+ compliant)
// - Added CANCEL and REFUND redeemer actions
// - Removed unsafe testing fallback in payout_to_nft_holder
// ============================================================================

use aiken/collection/dict.{Dict}
use aiken/collection/list
use aiken/interval.{Finite}
use cardano/address.{Address, Script, VerificationKey}
use cardano/assets.{AssetName, PolicyId, Value}
use cardano/assets
use cardano/transaction.{
  InlineDatum, Input, Output, OutputReference, Transaction,
}
use treasury_types.{
  AssetClass, OracleDatum, TreasuryDatum, TreasuryRedeemer,
}

// ============================================================================
// MAIN VALIDATOR ENTRYPOINT
// ============================================================================

validator treasury(oracle_script_hash: ByteArray) {
  spend(
    datum_opt: Option<TreasuryDatum>,
    redeemer: TreasuryRedeemer,
    own_ref: OutputReference,
    tx: Transaction,
  ) -> Bool {
    expect Some(datum) = datum_opt

    // Route based on redeemer action
    when redeemer.action is {
      "PAYOUT" -> validate_payout(oracle_script_hash, datum, own_ref, tx)
      "CANCEL" -> validate_cancel(oracle_script_hash, datum, own_ref, tx)
      "REFUND" -> validate_refund(oracle_script_hash, datum, own_ref, tx)
      _ -> False
    }
  }

  else(_) {
    fail @"Treasury: Only spend purpose supported"
  }
}

// ============================================================================
// ACTION VALIDATORS
// ============================================================================

/// Releases funds on authentic Oracle trigger to policy NFT holder
fn validate_payout(
  oracle_script_hash: ByteArray,
  datum: TreasuryDatum,
  own_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  // CHECK 1: Find and validate Oracle trigger in reference inputs (CIP-31)
  let oracle_trigger_valid: Bool =
    has_valid_oracle_trigger(
      oracle_script_hash,
      tx.reference_inputs,
      datum.policy_id,
      tx,
    )

  // CHECK 2: Verify vault contains enough payout_asset
  expect Some(vault_input) = find_script_input(tx.inputs, own_ref)
  let vault_value: Value = vault_input.output.value
  let has_funds: Bool =
    has_minimum_asset(vault_value, datum.payout_asset, datum.payout_amount)

  // CHECK 3: Ensure payout goes strictly to policy NFT holder (no fallback)
  let payout_sent: Bool =
    payout_to_nft_holder(
      tx.outputs,
      datum.policy_id,
      datum.payout_asset,
      datum.payout_amount,
    )

  // CHECK 4: Prevent value leakage:
  // sum of output values to script address >= sum of input values minus payout amount
  let script_address = vault_input.output.address
  let no_leakage: Bool =
    verify_no_leakage(
      tx.inputs,
      tx.outputs,
      script_address,
      datum.payout_asset,
      datum.payout_amount,
    )

  oracle_trigger_valid && has_funds && payout_sent && no_leakage
}

/// Allows treasury owner to cancel policy before any oracle trigger occurs
fn validate_cancel(
  oracle_script_hash: ByteArray,
  datum: TreasuryDatum,
  own_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  // 1. Transaction must be signed by treasury owner
  let signed_by_owner: Bool =
    list.has(tx.extra_signatories, datum.treasury_owner)

  // 2. Cancellation disallowed if an oracle trigger has already been published
  let oracle_triggered: Bool =
    has_valid_oracle_trigger(
      oracle_script_hash,
      tx.reference_inputs,
      datum.policy_id,
      tx,
    )

  // 3. Funds must be returned to treasury owner
  expect Some(vault_input) = find_script_input(tx.inputs, own_ref)
  let vault_amount =
    get_asset_amount(vault_input.output.value, datum.payout_asset)

  let owner_refunded: Bool =
    list.any(
      tx.outputs,
      fn(output) {
        when output.address.payment_credential is {
          VerificationKey(vkh) ->
            vkh == datum.treasury_owner && get_asset_amount(
              output.value,
              datum.payout_asset,
            ) >= vault_amount
          _ -> False
        }
      },
    )

  signed_by_owner && !oracle_triggered && owner_refunded
}

/// Allows refund of premium after policy expires without an oracle trigger
fn validate_refund(
  oracle_script_hash: ByteArray,
  datum: TreasuryDatum,
  own_ref: OutputReference,
  tx: Transaction,
) -> Bool {
  // 1. Refund only allowed when no active oracle trigger exists
  let oracle_triggered: Bool =
    has_valid_oracle_trigger(
      oracle_script_hash,
      tx.reference_inputs,
      datum.policy_id,
      tx,
    )

  // 2. Transaction must be authorized by treasury owner
  let signed_by_owner: Bool =
    list.has(tx.extra_signatories, datum.treasury_owner)

  // 3. Vault assets returned to treasury owner
  expect Some(vault_input) = find_script_input(tx.inputs, own_ref)
  let vault_amount =
    get_asset_amount(vault_input.output.value, datum.payout_asset)

  let refunded: Bool =
    list.any(
      tx.outputs,
      fn(output) {
        when output.address.payment_credential is {
          VerificationKey(vkh) ->
            vkh == datum.treasury_owner && get_asset_amount(
              output.value,
              datum.payout_asset,
            ) >= vault_amount
          _ -> False
        }
      },
    )

  !oracle_triggered && signed_by_owner && refunded
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/// Checks reference inputs for an authentic Oracle trigger with freshness validation
pub fn has_valid_oracle_trigger(
  oracle_script_hash: ByteArray,
  ref_inputs: List<Input>,
  policy_id: ByteArray,
  tx: Transaction,
) -> Bool {
  let oracle_input_opt: Option<Input> =
    list.find(
      ref_inputs,
      fn(input) {
        when input.output.address.payment_credential is {
          Script(hash) -> hash == oracle_script_hash
          _ -> False
        }
      },
    )

  when oracle_input_opt is {
    Some(oracle_input) ->
      when oracle_input.output.datum is {
        InlineDatum(data) -> {
          expect oracle_datum: OracleDatum = data
          // Basic match
          let matches =
            oracle_datum.policy_id == policy_id && oracle_datum.trigger == True

          // Freshness: oracle timestamp must be within max_age_ms of tx upper bound
          let fresh =
            when tx.validity_range.upper_bound.bound_type is {
              Finite(tx_upper) -> {
                let age = tx_upper - oracle_datum.timestamp
                age >= 0 && age <= oracle_datum.max_age_ms
              }
              _ -> False
            }

          matches && fresh
        }
        _ -> False
      }
    None -> False
  }
}

/// Locates the script input being spent by its OutputReference (Aiken v1.1+ compliant)
pub fn find_script_input(
  inputs: List<Input>,
  own_ref: OutputReference,
) -> Option<Input> {
  list.find(inputs, fn(input) { input.output_reference == own_ref })
}

/// Checks if a Value contains at least min_amount of an asset
pub fn has_minimum_asset(
  val: Value,
  asset: AssetClass,
  min_amount: Int,
) -> Bool {
  let quantity: Int = get_asset_amount(val, asset)
  quantity >= min_amount
}

/// Retrieves the quantity of a specific asset from Value
pub fn get_asset_amount(val: Value, asset: AssetClass) -> Int {
  assets.quantity_of(val, asset.policy_id, asset.asset_name)
}

/// Ensures payout reaches the policy NFT holder
/// SECURE: Fallback removed — strictly returns False if no NFT holder output found
pub fn payout_to_nft_holder(
  outputs: List<Output>,
  nft_policy_id: ByteArray,
  payout_asset: AssetClass,
  amount: Int,
) -> Bool {
  let nft_output_opt: Option<Output> =
    list.find(
      outputs,
      fn(output) {
        let nft_quantity: Int =
          count_assets_with_policy(output.value, nft_policy_id)
        nft_quantity > 0
      },
    )

  when nft_output_opt is {
    Some(nft_output) -> {
      let received: Int = get_asset_amount(nft_output.value, payout_asset)
      received >= amount
    }
    None -> False
  }
}

/// Enforces value conservation:
/// sum of output values to script address >= sum of input values minus payout amount
pub fn verify_no_leakage(
  inputs: List<Input>,
  outputs: List<Output>,
  script_address: Address,
  asset: AssetClass,
  payout_amount: Int,
) -> Bool {
  let total_input_amount =
    list.foldr(
      inputs,
      0,
      fn(input, acc) {
        if input.output.address == script_address {
          acc + get_asset_amount(input.output.value, asset)
        } else {
          acc
        }
      },
    )

  let total_output_amount =
    list.foldr(
      outputs,
      0,
      fn(output, acc) {
        if output.address == script_address {
          acc + get_asset_amount(output.value, asset)
        } else {
          acc
        }
      },
    )

  let expected_remaining = total_input_amount - payout_amount
  let target =
    if expected_remaining < 0 {
      0
    } else {
      expected_remaining
    }
  total_output_amount >= target
}

/// Counts total tokens from a specific policy in Value
pub fn count_assets_with_policy(val: Value, policy: PolicyId) -> Int {
  let policy_assets: Dict<AssetName, Int> = assets.tokens(val, policy)
  dict.foldr(policy_assets, 0, fn(_name, qty, acc) { acc + qty })
}
