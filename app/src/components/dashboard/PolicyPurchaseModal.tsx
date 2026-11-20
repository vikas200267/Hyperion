'use client';

import React, { useState, useEffect } from 'react';
import { X, Shield, Calculator, Check, AlertCircle, RefreshCw, Zap, ExternalLink } from 'lucide-react';
import { POLICY_TYPES, PolicyTypeConfig } from '@/lib/policyTypes';
import { usePhase5Wallet } from '@/context/WalletProvider';
import { TREASURY_SCRIPT_ADDRESS } from '@/lib/blockchain';

interface PolicyPurchaseModalProps {
  policyKey: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newPolicy: any) => void;
  isDemo?: boolean;
}

export function PolicyPurchaseModal({
  policyKey,
  isOpen,
  onClose,
  onSuccess,
  isDemo = false,
}: PolicyPurchaseModalProps) {
  const { connected, walletAddress, lucid } = usePhase5Wallet();
  const policy: PolicyTypeConfig | null = policyKey ? POLICY_TYPES[policyKey] || null : null;

  // Form State
  const [coverage, setCoverage] = useState<number>(policy ? policy.coverage : 500);
  const [threshold, setThreshold] = useState<number>(policy ? policy.threshold : 25);
  const [latitude, setLatitude] = useState<number>(25.7617); // Miami default
  const [longitude, setLongitude] = useState<number>(-80.1918);
  const [locationName, setLocationName] = useState<string>('Miami, FL');

  // Real Risk Premium State
  const [loadingPremium, setLoadingPremium] = useState<boolean>(false);
  const [premium, setPremium] = useState<number>(policy ? policy.basePremium : 50);
  const [riskBreakdown, setRiskBreakdown] = useState<any>(null);
  const [riskError, setRiskError] = useState<string | null>(null);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Sync defaults when policy changes
  useEffect(() => {
    if (policy) {
      setCoverage(policy.coverage);
      setThreshold(policy.threshold);
      fetchRealRiskPremium(policy.id, policy.coverage, latitude, longitude, policy.threshold);
    }
  }, [policyKey]);

  // Call real risk API
  const fetchRealRiskPremium = async (
    pType: string,
    cov: number,
    lat: number,
    lon: number,
    thresh: number
  ) => {
    try {
      setLoadingPremium(true);
      setRiskError(null);

      const res = await fetch('/api/risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policy_type: pType,
          coverage: cov,
          latitude: lat,
          longitude: lon,
          threshold: thresh,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to evaluate risk quotation');
      }

      const data = await res.json();
      if (data.premium) {
        setPremium(data.premium);
        setRiskBreakdown(data.breakdown || null);
      }
    } catch (err: any) {
      console.error('Error fetching risk assessment:', err);
      setRiskError(err?.message || 'Quotation failed');
    } finally {
      setLoadingPremium(false);
    }
  };

  const handleCoverageChange = (val: number) => {
    setCoverage(val);
    if (policy) {
      fetchRealRiskPremium(policy.id, val, latitude, longitude, threshold);
    }
  };

  const handleThresholdChange = (val: number) => {
    setThreshold(val);
    if (policy) {
      fetchRealRiskPremium(policy.id, coverage, latitude, longitude, val);
    }
  };

  const handleLocationPreset = (name: string, lat: number, lon: number) => {
    setLocationName(name);
    setLatitude(lat);
    setLongitude(lon);
    if (policy) {
      fetchRealRiskPremium(policy.id, coverage, lat, lon, threshold);
    }
  };

  const handlePurchase = async () => {
    if (!policy) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      let finalTxHash = '';

      // On-chain payment for live wallet users
      if (!isDemo && connected) {
        if (!lucid || !walletAddress) {
          throw new Error('Wallet transaction builder not initialized. Please ensure NEXT_PUBLIC_BLOCKFROST_API_KEY is configured in your environment to submit on-chain Cardano Preprod transactions, or switch to Demo Mode.');
        }

        try {
          const treasuryAddr = TREASURY_SCRIPT_ADDRESS || 'addr_test1qre4w2px5vcv0ygh5pt2yfxkdfqu9m9j63z9w9egh4spg0z3n0d3vllmyqwsx5wktcd8cc3sq835lu7drv2xwl2wywfgsqt6m9u';
          const lovelaceAmount = BigInt(Math.max(1, Math.floor(premium)) * 1_000_000);

          const tx = await lucid.newTx()
            .payToAddress(treasuryAddr, { lovelace: lovelaceAmount })
            .complete();

          const signedTx = await tx.sign().complete();
          finalTxHash = await signedTx.submit();
        } catch (blockchainErr: any) {
          console.error('Lucid on-chain submission error:', blockchainErr);
          throw new Error(`On-chain transaction failed: ${blockchainErr?.message || 'Transaction rejected by wallet'}. Ensure your wallet is set to Cardano Preprod testnet and contains sufficient testnet ADA.`);
        }
      } else {
        finalTxHash = `DEMO_TX_${Date.now().toString(16).toUpperCase()}`;
      }

      setTxHash(finalTxHash);

      // Create policy record in backend
      const effectiveWallet = (!isDemo && connected && walletAddress)
        ? walletAddress
        : 'demo_addr1qx2kd28nq8ac5prwg32hhvudlwggpgfp8utlyqxu7';

      const createRes = await fetch('/api/policies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          wallet_address: effectiveWallet,
          type: policy.id,
          coverage,
          threshold,
          location_lat: latitude,
          location_lon: longitude,
          premium,
          tx_hash: finalTxHash,
        }),
      });

      if (!createRes.ok) {
        const errorData = await createRes.json().catch(() => ({}));
        throw new Error(errorData.detail || errorData.error || 'Failed to save policy to backend');
      }

      const savedPolicy = await createRes.json();
      onSuccess(savedPolicy);
      onClose();
    } catch (err: any) {
      setSubmitError(err?.message || 'Failed to complete policy purchase');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !policy) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className="p-3 rounded-xl border border-slate-200 dark:border-slate-700"
              style={{ backgroundColor: `${policy.color}15` }}
            >
              <policy.icon className="h-6 w-6" style={{ color: policy.color }} />
            </div>
            <div>
              <h3 className="text-xl font-black text-slate-900 dark:text-white">
                Purchase {policy.name}
              </h3>
              <p className="text-xs text-slate-500 font-mono">
                {isDemo ? '🟣 DEMO MODE · SIMULATED' : '🟢 LIVE CARDANO PREPROD'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Location Presets */}
          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider block mb-2">
              Coverage Location
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { name: 'Miami, FL', lat: 25.7617, lon: -80.1918 },
                { name: 'New Orleans, LA', lat: 29.9511, lon: -90.0715 },
                { name: 'Houston, TX', lat: 29.7604, lon: -95.3698 },
              ].map((loc) => (
                <button
                  key={loc.name}
                  type="button"
                  onClick={() => handleLocationPreset(loc.name, loc.lat, loc.lon)}
                  className={`px-3 py-2 text-xs font-semibold rounded-xl border transition-all text-center ${
                    locationName === loc.name
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {loc.name}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders: Coverage & Trigger */}
          <div className="space-y-4 bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div>
              <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <span>Coverage Payout</span>
                <span className="font-mono text-blue-600 dark:text-blue-400 text-sm">{coverage} ADA</span>
              </div>
              <input
                type="range"
                min={100}
                max={2000}
                step={50}
                value={coverage}
                onChange={(e) => handleCoverageChange(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                <span>Parametric Threshold Trigger</span>
                <span className="font-mono text-purple-600 dark:text-purple-400 text-sm">
                  {policy.condition} {threshold} {policy.unit}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={policy.sliderMax}
                step={5}
                value={threshold}
                onChange={(e) => handleThresholdChange(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer"
              />
            </div>
          </div>

          {/* Real Actuarial Premium Card */}
          <div className="bg-gradient-to-br from-blue-900/10 via-indigo-900/10 to-purple-900/10 border border-blue-500/30 rounded-2xl p-4">
            <div className="flex justify-between items-start mb-2">
              <div className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-blue-500" />
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Deterministic Premium Quote
                </span>
              </div>
              {loadingPremium ? (
                <RefreshCw className="h-4 w-4 text-blue-500 animate-spin" />
              ) : (
                <span className="text-2xl font-black font-mono text-blue-600 dark:text-blue-400">
                  {premium.toFixed(2)} ADA
                </span>
              )}
            </div>

            {riskBreakdown && (
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] font-mono text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>Base Rate: {(riskBreakdown.base_rate * 100).toFixed(1)}%</div>
                <div>Location Multiplier: {riskBreakdown.location_factor}x</div>
                <div>Season Factor: {riskBreakdown.season_factor}x</div>
                <div>Coverage Tier: {riskBreakdown.coverage_factor}x</div>
              </div>
            )}

            {riskError && (
              <div className="text-xs text-amber-500 mt-2 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>{riskError}</span>
              </div>
            )}
          </div>

          {submitError && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-500 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-6 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handlePurchase}
            disabled={isSubmitting || loadingPremium}
            className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl shadow-lg hover:shadow-blue-500/25 flex items-center gap-2 transition-all active:scale-[0.98]"
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>Processing On-Chain...</span>
              </>
            ) : (
              <>
                <Zap className="h-4 w-4" />
                <span>Confirm & Pay {premium.toFixed(2)} ADA</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PolicyPurchaseModal;
