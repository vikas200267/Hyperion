// Re-export for compatibility with `use hyperion/contracts/lib/phase3_types.{...}`
pub use hyperion/contracts/phase3_types.{
  Phase3OracleDatum, Phase3OracleRedeemer, phase3_build_message,
  phase3_extract_datum, phase3_get_timestamp, phase3_get_wind_speed,
  phase3_oracle_triggered, phase3_verify_policy,
}
