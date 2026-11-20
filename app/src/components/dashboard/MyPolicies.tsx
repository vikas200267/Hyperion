'use client';

import React, { useEffect, useState } from 'react';
import { 
  Shield, AlertTriangle, CheckCircle, Clock, ExternalLink, 
  ArrowRight, RefreshCw, FileText, Zap 
} from 'lucide-react';
import { POLICY_TYPES } from '@/lib/policyTypes';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { usePhase5Wallet } from '@/context/WalletProvider';
import { Policy } from '@/lib/types/hyperion';
import { cn } from '@/lib/utils';

interface MyPoliciesProps {
  onOpenClaim: (policy: Policy) => void;
  onBrowseMarketplace: () => void;
  isDemo?: boolean;
}

export function MyPolicies({ onOpenClaim, onBrowseMarketplace, isDemo = false }: MyPoliciesProps) {
  const { connected, walletAddress } = usePhase5Wallet();
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [lastFetched, setLastFetched] = useState<number | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const fetchPolicies = async () => {
    try {
      setLoading(true);
      setFetchError(null);

      const effectiveWallet = (!isDemo && connected && walletAddress)
        ? walletAddress
        : 'demo_addr1qx2kd28nq8ac5prwg32hhvudlwggpgfp8utlyqxu7';

      const url = `/api/policies?wallet_address=${encodeURIComponent(effectiveWallet)}`;
      const res = await fetch(url);

      if (!res.ok) {
        throw new Error('Failed to load policies from backend');
      }

      const data = await res.json();
      setPolicies(Array.isArray(data) ? data : []);
      setLastFetched(Date.now());
    } catch (err: any) {
      console.error('Error fetching policies:', err);
      setFetchError(err?.message || 'Could not load policies');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelPolicy = async (policyId: string) => {
    if (!window.confirm('Are you sure you want to cancel this policy? A prorated refund minus 10% administrative fee will be returned to your account.')) {
      return;
    }

    try {
      setCancellingId(policyId);
      const res = await fetch(`/api/policies/${policyId}/cancel`, {
        method: 'POST',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || 'Cancellation failed');
      }

      await fetchPolicies();
    } catch (err: any) {
      alert(err?.message || 'Failed to cancel policy');
    } finally {
      setCancellingId(null);
    }
  };

  useEffect(() => {
    fetchPolicies();
  }, [connected, walletAddress, isDemo]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              My Policies
            </h2>
            <DataFreshnessIndicator
              timestamp={lastFetched}
              isDemo={isDemo}
              isUnavailable={!!fetchError}
              label="Policy Registry"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Active on-chain insurance contracts monitored by the Sentinel Oracle Swarm
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchPolicies}
            disabled={loading}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
            title="Refresh policies"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </button>

          <button
            onClick={onBrowseMarketplace}
            className="px-4 py-2.5 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white shadow-md hover:shadow-blue-500/20 flex items-center gap-2 transition-all"
          >
            <Zap className="h-4 w-4" />
            <span>New Coverage</span>
          </button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {['ALL', 'ACTIVE', 'CLAIMED', 'CANCELLED', 'EXPIRED'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={cn(
              'px-3 py-1 text-xs font-bold rounded-lg uppercase tracking-wider transition-all',
              filterStatus === st
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            )}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Loading & Error States */}
      {loading && policies.length === 0 && (
        <div className="py-20 flex flex-col items-center justify-center text-slate-400 gap-3">
          <RefreshCw className="h-8 w-8 animate-spin text-blue-500" />
          <p className="text-sm font-mono">Syncing policy records from database...</p>
        </div>
      )}

      {fetchError && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-xs text-red-500 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            <span>{fetchError}</span>
          </div>
          <button onClick={fetchPolicies} className="underline font-bold">
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && policies.length === 0 && !fetchError && (
        <div className="py-16 px-6 bg-white dark:bg-slate-900/60 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800 text-center max-w-lg mx-auto">
          <div className="w-16 h-16 bg-blue-50 dark:bg-blue-950/40 text-blue-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Shield className="h-8 w-8" />
          </div>
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            No Active Policies Found
          </h3>
          <p className="text-xs text-slate-500 mb-6 leading-relaxed">
            You do not currently have any active parametric insurance policies. Browse the catalog to secure automated, instant-payout coverage.
          </p>
          <button
            onClick={onBrowseMarketplace}
            className="px-6 py-3 rounded-xl font-bold text-xs bg-blue-600 hover:bg-blue-500 text-white shadow-lg flex items-center gap-2 mx-auto transition-all"
          >
            <span>Explore Coverage Catalog</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Policy Cards Grid */}
      {(() => {
        const filteredPolicies = policies.filter(
          (p) => filterStatus === 'ALL' || (p.status || '').toUpperCase() === filterStatus
        );

        if (filteredPolicies.length === 0 && policies.length > 0) {
          return (
            <div className="py-12 text-center text-slate-400 font-mono text-xs">
              No policies match status &apos;{filterStatus}&apos;.
            </div>
          );
        }

        return (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredPolicies.map((p) => {
              const typeKey = (p.type || 'hurricane').toUpperCase();
              const config = POLICY_TYPES[typeKey] || POLICY_TYPES.HURRICANE;
              const Icon = config.icon;

              const isClaimed = p.status === 'claimed';
              const isActive = p.status === 'active';
              const isCancelled = p.status === 'cancelled';
              const isExpired = p.status === 'expired';

              return (
                <div
                  key={p.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700"
                          style={{ backgroundColor: `${config.color}15` }}
                        >
                          <Icon className="h-5 w-5" style={{ color: config.color }} />
                        </div>
                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-white text-base">
                            {config.name}
                          </h4>
                          <span className="text-[10px] font-mono text-slate-400">
                            ID: {p.id.slice(0, 10)}...
                          </span>
                        </div>
                      </div>

                      <span
                        className={cn(
                          'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full uppercase',
                          isActive && 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20',
                          isClaimed && 'bg-purple-500/10 text-purple-500 border border-purple-500/20',
                          isCancelled && 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
                          isExpired && 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
                          !isActive && !isClaimed && !isCancelled && !isExpired && 'bg-slate-500/10 text-slate-400 border border-slate-500/20'
                        )}
                      >
                        {p.status}
                      </span>
                    </div>

                    {/* Policy Specifications */}
                    <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-xs mb-4">
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-bold">Coverage</div>
                        <div className="font-mono font-bold text-blue-600 dark:text-blue-400 text-sm">
                          {p.coverage} ADA
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-bold">Trigger Rule</div>
                        <div className="font-mono font-bold text-slate-700 dark:text-slate-300">
                          {config.condition} {p.threshold} {config.unit}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-bold">Location</div>
                        <div className="font-mono text-slate-700 dark:text-slate-300 truncate">
                          {p.location_lat?.toFixed(2)}, {p.location_lon?.toFixed(2)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 text-[10px] uppercase font-bold">Premium Paid</div>
                        <div className="font-mono text-slate-700 dark:text-slate-300">
                          {p.premium} ADA
                        </div>
                      </div>
                    </div>

                    {p.tx_hash && (
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-4 px-1">
                        <span>Tx: {p.tx_hash.slice(0, 12)}...</span>
                        {p.tx_hash.startsWith('DEMO') ? (
                          <span className="text-[10px] text-purple-400 font-bold">Demo Tx</span>
                        ) : (
                          <a
                            href={`https://preprod.cardanoscan.io/transaction/${p.tx_hash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-blue-500 hover:underline flex items-center gap-1"
                          >
                            <span>Preprod Scan</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 space-y-2">
                    <button
                      onClick={() => onOpenClaim(p)}
                      disabled={isClaimed || isCancelled || isExpired}
                      className={cn(
                        'w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all',
                        isClaimed || isCancelled || isExpired
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                          : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md hover:shadow-emerald-500/20'
                      )}
                    >
                      <FileText className="h-4 w-4" />
                      <span>
                        {isClaimed
                          ? 'Claim Settled'
                          : isCancelled
                          ? 'Policy Cancelled'
                          : isExpired
                          ? 'Policy Expired'
                          : 'Adjudicate / File Claim'}
                      </span>
                    </button>

                    {isActive && (
                      <button
                        onClick={() => handleCancelPolicy(p.id)}
                        disabled={cancellingId === p.id}
                        className="w-full py-2 px-4 rounded-xl font-bold text-xs border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-all flex items-center justify-center gap-1"
                      >
                        {cancellingId === p.id ? 'Cancelling...' : 'Cancel Coverage & Refund'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}
    </div>
  );
}

export default MyPolicies;
