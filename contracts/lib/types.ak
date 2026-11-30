// =============================================================================
// Hyperion Smart Contracts - Shared Types Library
// Common types used across validators
// =============================================================================

use cardano/transaction.{OutputReference}
use phase3_types.{Phase3OracleRedeemer}

// Oracle data structure for parametric triggers
pub type OracleData {
  source_id: ByteArray,
  timestamp: Int,
  data_type: DataType,
  value: Int,
  signature: ByteArray,
}

// Types of parametric data supported
pub type DataType {
  Weather
  Temperature
  Rainfall
  WindSpeed
  Earthquake
  FlightDelay
  Custom { identifier: ByteArray }
}

// Insurance policy status
pub type PolicyStatus {
  Active
  Triggered
  Expired
  Cancelled
  PaidOut
}

// Protocol configuration
pub type ProtocolConfig {
  admin_pkh: ByteArray,
  oracle_pkh: ByteArray,
  fee_address: ByteArray,
  fee_bps: Int,
  min_premium: Int,
  max_coverage: Int,
}

// Policy state representing an insurance policy
pub type PolicyState {
  owner: ByteArray,
  premium_paid: Int,
  coverage_amount: Int,
  trigger_threshold: Int,        // Wind speed threshold in m/s × 100
  expiry_slot: Int,
  is_active: Bool,
  oracle_ref: OutputReference,   // Reference to Phase 3 Oracle UTxO
  policy_id: ByteArray,          // 28-byte policy identifier
  treasury_address: ByteArray,   // Treasury script hash — premium must be sent here
}

// Redeemer actions for the policy validator
pub type PolicyAction {
  CreatePolicy
  TriggerPayout { oracle_redeemer: Phase3OracleRedeemer }
  CancelPolicy
  ExpirePolicy
}
