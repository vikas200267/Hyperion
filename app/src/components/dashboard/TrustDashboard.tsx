'use client';

import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, CheckCircle2, Lock, Cpu, Eye, FileText, 
  ExternalLink, Terminal, Download, ArrowRight, RefreshCw, Key
} from 'lucide-react';
import { useWebSocket } from '@/hooks/use-websocket';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { TreasurySummary } from '@/lib/types/hyperion';
import { cn } from '@/lib/utils';

export function TrustDashboard() {
  const { oracleStatus, lastMessage } = useWebSocket();
  const [selectedAuditLog, setSelectedAuditLog] = useState<string>('ORACLE_SIG');
  const [proofBundle, setProofBundle] = useState<any>(null);
  const [loadingProof, setLoadingProof] = useState<boolean>(false);
  const [verificationResult, setVerificationResult] = useState<any>(null);
  const [treasury, setTreasury] = useState<TreasurySummary | any>(null);

  const fetchTreasury = async () => {
    try {
      const res = await fetch('/api/treasury/summary');
      if (res.ok) {
        const data = await res.json();
        setTreasury(data);
      }
    } catch (err) {
      console.warn('Failed to fetch treasury summary:', err);
    }
  };

  // Load a live cryptographic proof bundle from active policies & live weather telemetry
  const loadLiveAttestation = async () => {
    try {
      setLoadingProof(true);
      fetchTreasury();

      const [policiesRes, weatherRes] = await Promise.allSettled([
        fetch('/api/policies'),
        fetch('/api/weather?lat=25.7617&lon=-80.1918'),
      ]);

      let activePolicy: any = null;
      if (policiesRes.status === 'fulfilled' && policiesRes.value.ok) {
        const pData = await policiesRes.value.json();
        const list = Array.isArray(pData) ? pData : pData.policies || [];
        activePolicy = list[0] || null;
      }

      let liveWind = 0;
      if (weatherRes.status === 'fulfilled' && weatherRes.value.ok) {
        const wData = await weatherRes.value.json();
        if (typeof wData.wind_speed === 'number') {
          liveWind = wData.wind_speed;
        }
      }

      const res = await fetch('/api/proofs/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_id: activePolicy?.policy_id || activePolicy?.id || '00000000000000000000000000000000000000000000000000000000',
          location_id: activePolicy?.location_name || 'NOAA_KMIA',
          wind_speed_ms: liveWind,
          threshold_ms: activePolicy?.trigger_wind_speed || 25.0,
          latitude: activePolicy?.latitude ?? 25.7617,
          longitude: activePolicy?.longitude ?? -80.1918,
          on_chain_tx_hash: activePolicy?.tx_hash || null
        }),
      });
      const data = await res.json();
      if (data.bundle) {
        setProofBundle(data.bundle);

        // Verify locally via backend
        const vRes = await fetch('/api/proofs/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ proof_bundle: data.bundle }),
        });
        const vData = await vRes.json();
        setVerificationResult(vData.verification);
      }
    } catch (err) {
      console.error('Failed to load live proof:', err);
    } finally {
      setLoadingProof(false);
    }
  };

  useEffect(() => {
    loadLiveAttestation();
    fetchTreasury();
  }, []);

  const stages = [
    {
      step: '01',
      title: 'Atmospheric Ingestion',
      agent: 'Meteorologist Agent',
      status: 'VERIFIED',
      desc: 'Dual-feed meteorological telemetry ingested from NOAA National Hurricane Center models and Open-Meteo ECMWF. Rate limit and freshness checked.',
    },
    {
      step: '02',
      title: 'Anomaly Audit & Sensor Mesh',
      agent: 'Auditor Agent',
      status: 'VERIFIED',
      desc: 'Inter-station variance validation (< 3.0 m/s threshold). Sensor noise filtering and temporal gradient integrity confirmation.',
    },
    {
      step: '03',
      title: 'Cryptographic Adjudication',
      agent: 'Arbiter Agent',
      status: 'VERIFIED',
      desc: 'Canonical CBOR message serialization (HYPERION_ORACLE_V1). Ed25519 signature generated with deterministic nonce replay protection.',
    },
    {
      step: '04',
      title: 'Smart Contract Execution',
      agent: 'Cardano Preprod',
      status: 'TESTNET_ACTIVE',
      desc: 'treasury.ak and phase3_oracle.ak spend validation. CIP-31 reference input inspection and no-leakage invariant enforcement.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <span className="w-1.5 h-8 bg-gradient-to-b from-emerald-500 to-teal-500 rounded-full" />
            Trust & Transparency Engine
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Auditable provenance for every insurance decision, oracle signature, and treasury disbursement.
          </p>
        </div>
        <button
          onClick={loadLiveAttestation}
          disabled={loadingProof}
          className="px-4 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-all flex items-center gap-2 self-start md:self-auto"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loadingProof && 'animate-spin')} />
          Inspect Live Attestation
        </button>
      </div>

      {/* 4-Stage Verification Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stages.map((st) => (
          <div
            key={st.step}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm relative overflow-hidden"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400">
                STAGE {st.step}
              </span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full">
                {st.status}
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {st.title}
            </h3>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5">
              {st.agent}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
              {st.desc}
            </p>
          </div>
        ))}
      </div>

      {/* Treasury & Solvency Health Panel */}
      {treasury && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Protocol Solvency & Treasury Reserve Accounting
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Real-time on-chain value conservation and statutory liquidity buffer tracking
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={cn(
                'px-3 py-1 text-xs font-mono font-bold rounded-xl border',
                treasury.is_solvent
                  ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-600 border-rose-500/20'
              )}>
                {treasury.is_solvent ? '100% SOLVENT PROTOCOL' : 'CAPITAL CALL REQUIRED'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Liquid Reserves</div>
              <div className="text-xl font-black font-mono text-emerald-500 mt-0.5">
                {treasury.available_reserves_ada.toLocaleString()} ADA
              </div>
              <span className="text-[10px] text-slate-400 font-mono">100,000 Seed + Net Inflows</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Reserve Ratio</div>
              <div className="text-xl font-black font-mono text-blue-500 mt-0.5">
                {treasury.solvency_ratio_pct}%
              </div>
              <span className="text-[10px] text-slate-400 font-mono">Min 20% Required</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Active Exposure</div>
              <div className="text-xl font-black font-mono text-purple-500 mt-0.5">
                {treasury.active_exposure_ada.toLocaleString()} ADA
              </div>
              <span className="text-[10px] text-slate-400 font-mono">Active Policy Liabilities</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Cumulative Payouts</div>
              <div className="text-xl font-black font-mono text-slate-700 dark:text-slate-300 mt-0.5">
                {treasury.total_payouts_disbursed.toLocaleString()} ADA
              </div>
              <span className="text-[10px] text-slate-400 font-mono">Automated Settlements</span>
            </div>
          </div>
        </div>
      )}

      {/* Cryptographic Attestation Inspector */}
      {proofBundle && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-emerald-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Verifiable Cryptographic Proof of Trigger
                </h3>
              </div>
              <p className="text-xs font-mono text-slate-500 mt-1">
                Proof ID: {proofBundle.proof_id} • Algorithm: {proofBundle.cryptographic_attestation.algorithm}
              </p>
            </div>

            {verificationResult?.valid && (
              <div className="flex items-center gap-2 px-3 py-1.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs font-mono font-bold">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <span>CRYPTOGRAPHICALLY VALIDATED</span>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono mb-4">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1 overflow-x-auto">
              <div className="text-slate-500 text-[10px] uppercase font-bold">Oracle Verification Key (VK):</div>
              <div className="text-slate-800 dark:text-slate-200 select-all break-all">
                {proofBundle.cryptographic_attestation.oracle_verification_key}
              </div>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl space-y-1 overflow-x-auto">
              <div className="text-slate-500 text-[10px] uppercase font-bold">Ed25519 Signature:</div>
              <div className="text-emerald-600 dark:text-emerald-400 select-all break-all">
                {proofBundle.cryptographic_attestation.signature}
              </div>
            </div>
          </div>

          {/* Raw JSON Code Block */}
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-300 p-4 font-mono text-[11px] max-h-64 overflow-y-auto">
            <pre>{JSON.stringify(proofBundle, null, 2)}</pre>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Offline Verification: <code>python scripts/verify_proof.py --test</code></span>
            <button
              onClick={() => {
                const blob = new Blob([JSON.stringify(proofBundle, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${proofBundle.proof_id}.json`;
                a.click();
              }}
              className="text-emerald-600 hover:text-emerald-500 font-bold flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Download Attestation JSON
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
