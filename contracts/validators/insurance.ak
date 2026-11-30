// =============================================================================
// Hyperion Smart Contracts - Parametric Insurance Validator
// Integrated with Phase 3 Oracle Validator
// =============================================================================

use aiken/collection/list
use aiken/interval.{Finite}
use cardano/assets
use cardano/transaction.{OutputReference, Transaction}
use phase3_types.{
  phase3_get_wind_speed, phase3_oracle_triggered, phase3_verify_policy,
}
use cardano/address.{Script, VerificationKey}
use types.{
  CancelPolicy, CreatePolicy, ExpirePolicy, PolicyAction, PolicyState,
  TriggerPayout,
}

// Main validator function
validator parametric_insurance {
  spend(
    datum_opt: Option<PolicyState>,
    redeemer: PolicyAction,
    _own_ref: OutputReference,
    tx: Transaction,
  ) -> Bool {
    expect Some(policy) = datum_opt

    when redeemer is {
      CreatePolicy -> {
        // Premium must go to the declared treasury script address
        let premium_to_treasury =
          list.any(
            tx.outputs,
            fn(output) {
              let is_treasury =
                when output.address.payment_credential is {
                  Script(hash) -> hash == policy.treasury_address
                  _ -> False
                }
              is_treasury && assets.lovelace_of(output.value) >= policy.premium_paid
            },
          )

        policy.premium_paid > 0 && policy.coverage_amount > 0 && policy.is_active && premium_to_treasury
      }

      TriggerPayout { oracle_redeemer } -> {
        // 1. Verify oracle was triggered in this transaction
        expect phase3_oracle_triggered(policy.oracle_ref, tx)

        // 2. Verify policy ID matches oracle trigger
        expect phase3_verify_policy(oracle_redeemer, policy.policy_id)

        // 3. Extract wind speed from oracle
        let wind_speed = phase3_get_wind_speed(oracle_redeemer)

        // 4. Verify parametric condition met
        expect wind_speed >= policy.trigger_threshold

        // 5. Verify policy is active
        expect policy.is_active

        // 6. Calculate payout based on wind speed severity and verify payout cap
        let payout =
          calculate_payout(
            policy.coverage_amount,
            wind_speed,
            policy.trigger_threshold,
          )

        // Payout cap check: payout must not exceed coverage amount
        expect payout <= policy.coverage_amount
        expect payout > 0

        // 7. Verify payout goes to policy owner
        let payout_to_owner =
          list.any(
            tx.outputs,
            fn(output) {
              let is_owner =
                when output.address.payment_credential is {
                  VerificationKey(vkh) -> vkh == policy.owner
                  _ -> False
                }
              is_owner && assets.lovelace_of(output.value) >= payout
            },
          )
        expect payout_to_owner

        True
      }

      CancelPolicy -> {
        // REAL implementation: verify owner signature from extra_signatories
        verify_owner_signature(tx, policy.owner)
      }

      ExpirePolicy -> {
        // Verify expiry slot has passed
        expect verify_expiry(tx, policy.expiry_slot)
        // Verify swept funds go to policy owner
        let refund_to_owner =
          list.any(
            tx.outputs,
            fn(output) {
              when output.address.payment_credential is {
                VerificationKey(vkh) -> vkh == policy.owner
                _ -> False
              }
            },
          )
        refund_to_owner
      }
    }
  }

  else(_) {
    fail @"Insurance: Only spend purpose supported"
  }
}

// =============================================================================
// Helper Functions
// =============================================================================

/// Verify owner signature from transaction extra_signatories
pub fn verify_owner_signature(tx: Transaction, owner: ByteArray) -> Bool {
  list.has(tx.extra_signatories, owner)
}

/// Verify expiry slot has passed by checking the transaction upper validity bound
pub fn verify_expiry(tx: Transaction, expiry_slot: Int) -> Bool {
  when tx.validity_range.upper_bound.bound_type is {
    Finite(tx_upper) -> tx_upper >= expiry_slot
    _ -> False
  }
}

/// Calculate payout amount based on wind speed severity
/// Excess wind speed above threshold increases payout up to coverage_amount
pub fn calculate_payout(coverage: Int, wind_speed: Int, threshold: Int) -> Int {
  if threshold <= 0 {
    coverage
  } else {
    let excess = wind_speed - threshold
    let base_payout = coverage
    let severity_multiplier = 100 + excess * 100 / threshold
    let payout = base_payout * severity_multiplier / 100

    if payout > coverage {
      coverage
    } else {
      payout
    }
  }
}
