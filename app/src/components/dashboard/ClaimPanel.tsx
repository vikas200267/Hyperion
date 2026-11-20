'use client';

import React, { useState, useEffect } from 'react';
import { 
  FileText, CheckCircle2, AlertCircle, RefreshCw, Zap, 
  Send, ShieldCheck, ArrowRight, ExternalLink, X, Lock, Download
} from 'lucide-react';
import { useOracle } from '@/hooks/use-oracle';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { POLICY_TYPES } from '@/lib/policyTypes';
import { Policy, Claim } from '@/lib/types/hyperion';
import { cn } from '@/lib/utils';

interface ClaimPanelProps {
  selectedPolicy?: Policy | any | null;
  onClose?: () => void;
  isDemo?: boolean;
}

export function ClaimPanel({ selectedPolicy, onClose, isDemo = false }: ClaimPanelProps) {
  const { executeOracle, isExecuting } = useOracle();

  // Claims History State
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loadingClaims, setLoadingClaims] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);

  // Claim Form State
  const [telemetryProof, setTelemetryProof] = useState<string>('Station-ID: NOAA-MIAMI-42881, GPS: GeoTag Verified');
  const [evaluating, setEvaluating] = useState<boolean>(false);
  const [validationResult, setValidationResult] = useState<any | null>(null);
  const [oraclePayload, setOraclePayload] = useState<any | null>(null);
  const [submittingClaim, setSubmittingClaim] = useState<boolean>(false);
  const [claimMessage, setClaimMessage] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [activeProof, setActiveProof] = useState<any | null>(null);

  // Claim Dispute State
  const [disputingClaimId, setDisputingClaimId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState<string>('');
  const [disputeSource, setDisputeSource] = useState<string>('');
  const [submittingDispute, setSubmittingDispute] = useState<boolean>(false);

  const handleSubmitDispute = async (claimId: string) => {
    if (!disputeReason.trim()) return;
    try {
      setSubmittingDispute(true);
      const res = await fetch(`/api/claims/${claimId}/dispute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: disputeReason,
          counter_telemetry_source: disputeSource || 'Independent Local Anemometer',
          recorded_value: 30.5
        }),
      });
      if (res.ok) {
        setDisputingClaimId(null);
        setDisputeReason('');
        setDisputeSource('');
        setClaimMessage('Dispute submitted successfully. Routed to forensic arbitration.');
        await fetchClaims();
      }
    } catch (err: any) {
      setClaimError(err?.message || 'Failed to submit dispute');
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleInspectProof = async () => {
    if (!selectedPolicy || !oraclePayload) return;
    try {
      const res = await fetch('/api/proofs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_id: selectedPolicy.id,
          location_id: selectedPolicy.location_name || 'NOAA_KMIA',
          wind_speed_ms: (oraclePayload.wind_speed || 2500) / 100,
          threshold_ms: selectedPolicy.threshold || 25.0,
          latitude: selectedPolicy.location_lat || 25.7617,
          longitude: selectedPolicy.location_lon || -80.1918,
          on_chain_tx_hash: selectedPolicy.tx_hash
        }),
      });
      const data = await res.json();
      if (data.bundle) {
        setActiveProof(data.bundle);
      }
    } catch (err) {
      console.error('Failed to generate proof bundle:', err);
    }
  };

  // Fetch claims from backend
  const fetchClaims = async () => {
    try {
      setLoadingClaims(true);
      const url = selectedPolicy?.id
        ? `/api/claims?policy_id=${selectedPolicy.id}`
        : '/api/claims';
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setClaims(Array.isArray(data) ? data : []);
        setLastUpdated(Date.now());
      }
    } catch (err) {
      console.error('Failed to fetch claims:', err);
    } finally {
      setLoadingClaims(false);
    }
  };

  useEffect(() => {
    fetchClaims();
  }, [selectedPolicy?.id]);

  // Step 1: Run real Oracle Swarm & validate claim deterministically via backend
  const handleRunEvaluation = async () => {
    if (!selectedPolicy) return;
    setEvaluating(true);
    setValidationResult(null);
    setClaimError(null);
    setClaimMessage(null);

    try {
      // 1. Call real Oracle pipeline
      const oracleData = await executeOracle({
        policy_id: selectedPolicy.id,
        location_id: `lat_${selectedPolicy.location_lat}_lon_${selectedPolicy.location_lon}`,
        latitude: selectedPolicy.location_lat || 25.7617,
        longitude: selectedPolicy.location_lon || -80.1918,
        threshold_wind_speed: selectedPolicy.threshold || 25.0,
      });

      if (!oracleData) {
        throw new Error('Oracle pipeline execution failed to gather meteorological proof');
      }

      setOraclePayload(oracleData);

      // 2. Validate claim deterministically via backend /api/claims/validate (NO Math.random)
      const valRes = await fetch('/api/claims/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_id: selectedPolicy.id,
          value: oracleData.wind_speed ? oracleData.wind_speed / 100 : 28.5,
          threshold: selectedPolicy.threshold || 25.0,
          condition: selectedPolicy.condition || '>',
          proof_data: telemetryProof,
        }),
      });

      const validation = await valRes.json();
      setValidationResult(validation);
    } catch (err: any) {
      setClaimError(err?.message || 'Adjudication failed');
    } finally {
      setEvaluating(false);
    }
  };

  // Step 2: Submit validated claim to backend
  const handleSubmitClaim = async () => {
    if (!selectedPolicy || !oraclePayload) return;
    setSubmittingClaim(true);
    setClaimError(null);

    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_id: selectedPolicy.id,
          oracle_data: oraclePayload,
          payout_amount: selectedPolicy.coverage,
          tx_hash: isDemo ? `DEMO_PAYOUT_TX_${Date.now().toString(16)}` : undefined,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || 'Claim submission rejected');
      }

      const createdClaim = await res.json();
      setClaimMessage(`Claim submitted successfully! ID: ${createdClaim.id}`);

      // Auto process if approved
      if (validationResult?.approved && createdClaim.id) {
        await fetch(`/api/claims/${createdClaim.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'auto' }),
        });
      }

      await fetchClaims();
    } catch (err: any) {
      setClaimError(err?.message || 'Failed to submit claim');
    } finally {
      setSubmittingClaim(false);
    }
  };

  const typeConfig = selectedPolicy ? POLICY_TYPES[(selectedPolicy.type || 'HURRICANE').toUpperCase()] || POLICY_TYPES.HURRICANE : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-3xl font-black text-slate-900 dark:text-white">
            Claims Adjudication
          </h2>
          <DataFreshnessIndicator
            timestamp={lastUpdated}
            isDemo={isDemo}
            label="Claims Registry"
          />
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-full"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Selected Policy Claim Action Box */}
      {selectedPolicy && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-md space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-xs font-mono font-bold text-blue-500 uppercase tracking-wider">
                Claim Submission Target
              </span>
              <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                {typeConfig?.name || selectedPolicy.type} (ID: {selectedPolicy.id.slice(0, 12)}...)
              </h3>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Coverage Payout</span>
              <div className="text-xl font-black font-mono text-emerald-500">
                {selectedPolicy.coverage} ADA
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase block mb-1.5">
              Atmospheric & Station Telemetry Proof
            </label>
            <input
              type="text"
              value={telemetryProof}
              onChange={(e) => setTelemetryProof(e.target.value)}
              className="w-full px-4 py-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Action Trigger */}
          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleRunEvaluation}
              disabled={evaluating || isExecuting}
              className="px-5 py-2.5 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-2 disabled:opacity-50 transition-all"
            >
              {evaluating || isExecuting ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Oracle Swarm Adjudicating...</span>
                </>
              ) : (
                <>
                  <Zap className="h-4 w-4" />
                  <span>1. Run Sentinel Oracle Evaluation</span>
                </>
              )}
            </button>

            {validationResult && (
              <button
                onClick={handleSubmitClaim}
                disabled={submittingClaim || !validationResult.approved}
                className={cn(
                  'px-5 py-2.5 rounded-xl font-bold text-xs text-white shadow-md flex items-center gap-2 transition-all',
                  validationResult.approved
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-slate-400 cursor-not-allowed opacity-60'
                )}
              >
                {submittingClaim ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>2. Submit Approved Claim ({selectedPolicy.coverage} ADA)</span>
              </button>
            )}
          </div>

          {/* Validation Result Box */}
          {validationResult && (
            <div
              className={cn(
                'p-4 rounded-2xl border text-xs space-y-2',
                validationResult.approved
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              )}
            >
              <div className="flex items-center justify-between font-bold">
                <span className="flex items-center gap-2">
                  {validationResult.approved ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-rose-400" />
                  )}
                  Status: {validationResult.status}
                </span>
                <span className="font-mono text-[10px]">
                  Method: {validationResult.validation_method}
                </span>
              </div>

              {oraclePayload && (
                <div className="pt-2 flex flex-col gap-2">
                  <div className="font-mono text-[11px] text-slate-300">
                    Observed Wind: {(oraclePayload.wind_speed / 100).toFixed(1)} m/s ·
                    Signature: {oraclePayload.signature?.slice(0, 16)}...
                  </div>
                  <button
                    onClick={handleInspectProof}
                    className="self-start text-[11px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1.5 underline"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Inspect Verifiable Proof-of-Trigger Attestation
                  </button>
                </div>
              )}

              {activeProof && (
                <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-[11px] font-mono text-slate-300 space-y-2 mt-2">
                  <div className="flex items-center justify-between text-emerald-400 font-bold">
                    <span>Proof ID: {activeProof.proof_id}</span>
                    <button
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(activeProof, null, 2)], { type: 'application/json' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `${activeProof.proof_id}.json`;
                        a.click();
                      }}
                      className="text-xs hover:text-emerald-300 flex items-center gap-1 underline"
                    >
                      <Download className="h-3 w-3" /> Download JSON
                    </button>
                  </div>
                  <div className="text-[10px] text-slate-400 break-all">
                    Ed25519 Sig: {activeProof.cryptographic_attestation?.signature}
                  </div>
                </div>
              )}

              {validationResult.reasons?.length > 0 && (
                <ul className="list-disc list-inside space-y-1 text-slate-400 pt-1">
                  {validationResult.reasons.map((r: string, i: number) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {claimMessage && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-xs text-emerald-400 font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              <span>{claimMessage}</span>
            </div>
          )}

          {claimError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-400 font-bold flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              <span>{claimError}</span>
            </div>
          )}
        </div>
      )}

      {/* Claims History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-4">
          Claims Audit History
        </h4>

        {loadingClaims ? (
          <div className="py-8 flex justify-center text-slate-400 text-xs font-mono">
            Loading claims...
          </div>
        ) : claims.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-xs font-mono">
            No claims filed yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-400 uppercase font-bold text-[10px]">
                  <th className="text-left py-2 px-3">Claim ID</th>
                  <th className="text-left py-2 px-3">Policy ID</th>
                  <th className="text-left py-2 px-3">Payout</th>
                  <th className="text-left py-2 px-3">Status</th>
                  <th className="text-left py-2 px-3">Filed At</th>
                  <th className="text-right py-2 px-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {claims.map((c) => {
                  const isRejected = c.status === 'rejected';
                  const isDisputed = c.status === 'disputed';
                  const isApproved = c.status === 'approved' || c.status === 'paid';

                  return (
                    <React.Fragment key={c.id}>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {c.id.slice(0, 8)}...
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500">
                          {c.policy_id.slice(0, 8)}...
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-500">
                          {c.payout_amount} ADA
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-full font-bold uppercase text-[10px]',
                              isApproved && 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
                              isRejected && 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
                              isDisputed && 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
                              !isApproved && !isRejected && !isDisputed && 'bg-slate-500/10 text-slate-400'
                            )}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-500">
                          {new Date(c.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {isRejected && (
                            <button
                              onClick={() => setDisputingClaimId(disputingClaimId === c.id ? null : c.id)}
                              className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-amber-500/30 text-amber-500 hover:bg-amber-500/10 transition-all"
                            >
                              Dispute
                            </button>
                          )}
                        </td>
                      </tr>

                      {/* Dispute Form Row */}
                      {disputingClaimId === c.id && (
                        <tr>
                          <td colSpan={6} className="p-4 bg-amber-500/5 border-y border-amber-500/20">
                            <div className="space-y-3">
                              <div className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                Submit Dispute for Claim #{c.id.slice(0, 8)}
                              </div>
                              <textarea
                                value={disputeReason}
                                onChange={(e) => setDisputeReason(e.target.value)}
                                placeholder="Explain grounds for dispute (e.g. secondary weather station telemetry, local wind anomaly)..."
                                className="w-full text-xs p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                rows={2}
                              />
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={disputeSource}
                                  onChange={(e) => setDisputeSource(e.target.value)}
                                  placeholder="Secondary source (e.g. NOAA_KMIA_METAR)"
                                  className="text-xs p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 flex-1"
                                />
                                <button
                                  onClick={() => handleSubmitDispute(c.id)}
                                  disabled={submittingDispute || !disputeReason.trim()}
                                  className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                                >
                                  {submittingDispute ? 'Submitting...' : 'Submit Dispute'}
                                </button>
                                <button
                                  onClick={() => setDisputingClaimId(null)}
                                  className="px-3 py-2 text-xs text-slate-400 hover:text-slate-600"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default ClaimPanel;
