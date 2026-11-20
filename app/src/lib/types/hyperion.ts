/**
 * Project Hyperion - Global TypeScript Definitions
 * Type contracts aligning Frontend, REST API, WebSocket streams, and Cardano Contracts.
 */

export interface Policy {
  id: string;
  wallet_address: string;
  type: 'hurricane' | 'wind' | 'flood' | 'freeze' | 'drought';
  premium: number;
  coverage: number;
  threshold: number;
  location_lat: number;
  location_lon: number;
  status: 'active' | 'claimed' | 'expired' | 'cancelled';
  created_at: string;
  expires_at: string;
  tx_hash?: string | null;
}

export interface Claim {
  id: string;
  policy_id: string;
  oracle_data: string;
  status: 'submitted' | 'approved' | 'paid' | 'rejected' | 'disputed';
  payout_amount: number;
  tx_hash?: string | null;
  created_at: string;
}

export interface TreasurySummary {
  protocol_ada_balance: number;
  total_premiums_collected_ada: number;
  total_claims_paid_ada: number;
  total_active_exposure_ada: number;
  active_policies_count: number;
  available_reserves_ada: number;
  solvency_ratio_pct: number;
  health_status: 'HEALTHY' | 'MODERATE' | 'UNDER_RESERVED';
}

export interface TreasuryTransaction {
  id: string;
  policy_id?: string | null;
  claim_id?: string | null;
  tx_type: 'premium_payment' | 'claim_payout' | 'policy_refund' | 'treasury_seed';
  amount: number;
  tx_hash?: string | null;
  status: 'confirmed' | 'pending' | 'failed';
  created_at: string;
}

export interface RiskTwinSimulationResult {
  latitude: number;
  longitude: number;
  category: number;
  peak_wind_ms: number;
  distance_km: number;
  local_sustained_wind_ms: number;
  gust_factor: number;
  storm_surge_m: number;
  surface_pressure_hpa: number;
  monte_carlo: {
    iterations: number;
    annual_average_loss: number;
    value_at_risk_99_5: number;
    tail_value_at_risk: number;
    p_exceed_35ms: number;
    p_exceed_45ms: number;
  };
}

export interface TruthEngineResult {
  location_id: string;
  measurement_time: number;
  observations_count: number;
  consensus_value: number;
  credible_interval_95: [number, number];
  uncertainty_margin: number;
  confidence_score: number;
  status: 'CONFIRMED' | 'UNCERTAIN' | 'ESCALATED_HUMAN_IN_THE_LOOP';
  outliers_rejected: any[];
}

export interface ThreatCorridor {
  corridor_id: string;
  name: string;
  basin: string;
  system_name: string;
  severity: 'EXTREME' | 'HIGH' | 'MODERATE' | 'LOW';
  lat: number;
  lon: number;
  speed_kmh: number;
  target_arrival_hours: number;
  active_policies_in_zone: number;
}
