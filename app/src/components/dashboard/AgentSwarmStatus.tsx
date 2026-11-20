'use client';

import React, { useState, useEffect } from 'react';
import { 
  Activity, ShieldCheck, Cpu, RefreshCw, Key, CheckCircle2, 
  AlertTriangle, Radio, Server, Check
} from 'lucide-react';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { useWebSocket } from '@/hooks/use-websocket';
import { cn } from '@/lib/utils';

interface AgentSwarmStatusProps {
  isDemo?: boolean;
}

export function AgentSwarmStatus({ isDemo = false }: AgentSwarmStatusProps) {
  const { isConnected, oracleStatus: wsOracle } = useWebSocket();

  const [statusData, setStatusData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastCheck, setLastCheck] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchStatus = async () => {
    try {
      setLoading(true);
      setError(null);

      const res = await fetch('/api/oracle');
      if (!res.ok) {
        throw new Error('Could not reach Oracle Sentinel Swarm backend');
      }

      const data = await res.json();
      setStatusData(data);
      setLastCheck(Date.now());
    } catch (err: any) {
      setError(err?.message || 'Agent Swarm unreachable');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  // Update from websocket if available
  useEffect(() => {
    if (wsOracle) {
      setStatusData((prev: any) => ({ ...prev, ...wsOracle }));
      setLastCheck(Date.now());
    }
  }, [wsOracle]);

  const agents = [
    {
      name: 'Meteorologist Agent',
      role: 'Telemetry Ingestion',
      description: 'Collects and aggregates real-time sensory data from NOAA and OpenWeatherMap APIs.',
      status: statusData?.agent_swarm?.meteorologist || (error ? 'offline' : 'online'),
      color: 'text-cyan-400',
      badge: 'INGESTION',
    },
    {
      name: 'Auditor Agent',
      role: 'Multi-Source Cross-Audit',
      description: 'Audits data against atmospheric thermodynamic bounds and checks sensor anomaly variance.',
      status: statusData?.agent_swarm?.auditor || (error ? 'offline' : 'online'),
      color: 'text-amber-400',
      badge: 'VALIDATION',
    },
    {
      name: 'Arbiter Agent',
      role: 'Cryptographic Signer',
      description: 'Evaluates parametric policy triggers and signs payload with Aiken-compatible Ed25519 key.',
      status: statusData?.agent_swarm?.arbiter || (error ? 'offline' : 'online'),
      color: 'text-purple-400',
      badge: 'CONSENSUS',
    },
  ];

  const oracleVk = statusData?.oracle_vk || 'ed25519_pk1qre4w2px5vcv0ygh5pt2yfxkdfqu9m9j63z9w9egh4spg0z3n0d3v';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              Sentinel Swarm Telemetry
            </h2>
            <DataFreshnessIndicator
              timestamp={lastCheck}
              isDemo={isDemo}
              isUnavailable={!!error}
              label="Oracle Consensus"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time decentralized multi-agent oracle consensus verifying on-chain parametric triggers
          </p>
        </div>

        <button
          onClick={fetchStatus}
          disabled={loading}
          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all self-start sm:self-auto"
          title="Refresh Swarm Telemetry"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>
      </div>

      {/* Oracle Signer Key Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-2xl">
              <Key className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-slate-400 uppercase tracking-wider">
                Cardano Ed25519 Oracle Verification Key
              </div>
              <div className="text-sm font-mono font-bold text-slate-900 dark:text-white truncate max-w-md sm:max-w-xl">
                {oracleVk}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Aiken Validator Compatible
            </span>
          </div>
        </div>
      </div>

      {/* Agents Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {agents.map((agent) => {
          const isOnline = agent.status === 'online';
          return (
            <div
              key={agent.name}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between hover:border-slate-400 dark:hover:border-slate-700 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[10px] font-mono font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-lg">
                    {agent.badge}
                  </span>
                  <div className="flex items-center gap-1.5 text-xs font-mono">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full',
                        isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
                      )}
                    />
                    <span className={isOnline ? 'text-emerald-500 font-bold' : 'text-rose-500'}>
                      {agent.status.toUpperCase()}
                    </span>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
                  {agent.name}
                </h3>
                <div className="text-xs font-mono font-semibold text-blue-500 mb-3">
                  {agent.role}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
                  {agent.description}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Deterministic Logic</span>
                <span className="text-emerald-500 font-bold">100% Zero Randomness</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default AgentSwarmStatus;
