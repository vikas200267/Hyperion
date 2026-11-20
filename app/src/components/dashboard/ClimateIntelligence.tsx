'use client';

import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, CloudRain, Wind, AlertTriangle, CheckCircle2, 
  Activity, RefreshCw, Radio, Server, Layers 
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function ClimateIntelligence() {
  const [threats, setThreats] = useState<any[]>([]);
  const [pipelineStats, setPipelineStats] = useState<any>(null);
  const [truthResult, setTruthResult] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchThreatsAndStats = async () => {
    try {
      setLoading(true);
      const [tRes, sRes] = await Promise.all([
        fetch('/api/climate/threats'),
        fetch('/api/climate/telemetry/pipeline-stats'),
      ]);
      if (tRes.ok) setThreats(await tRes.json());
      if (sRes.ok) setPipelineStats(await sRes.json());

      // Run sample Multi-Oracle Truth adjudication
      const truthRes = await fetch('/api/climate/truth-engine/adjudicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threshold_ms: 25.0,
          observations: [
            { source: 'Open-Meteo/NOAA', wind_speed: 26.8, timestamp: Date.now() },
            { source: 'OpenWeatherMap', wind_speed: 25.9, timestamp: Date.now() },
            { source: 'NOAA_KMIA', wind_speed: 26.4, timestamp: Date.now() },
            { source: 'SYNOPTIC_METAR', wind_speed: 26.1, timestamp: Date.now() },
          ],
        }),
      });
      if (truthRes.ok) setTruthResult(await truthRes.json());
    } catch (err) {
      console.error('Failed to load climate intelligence:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchThreatsAndStats();
    const interval = setInterval(fetchThreatsAndStats, 15000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <span className="w-1.5 h-8 bg-gradient-to-b from-amber-500 to-rose-500 rounded-full" />
            Global Climate Intelligence & Truth Engine
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time storm threat corridors, Multi-Oracle Bayesian consensus verification, and burst ingestion telemetry.
          </p>
        </div>
        <button
          onClick={fetchThreatsAndStats}
          disabled={loading}
          className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center gap-2 self-start md:self-auto"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>Refresh Feeds</span>
        </button>
      </div>

      {/* Ingestion & Cache Telemetry Banner */}
      {pipelineStats && (
        <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-emerald-400 animate-pulse" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-400">
                Hyperscale Telemetry Ingestion Pipeline
              </span>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              Capacity: {pipelineStats.ingestion_pipeline?.max_buffer_capacity?.toLocaleString()} Events
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
            <div>
              <div className="text-slate-400 text-[10px] uppercase">Ring Buffer Queue</div>
              <div className="text-xl font-bold text-white mt-0.5">
                {pipelineStats.ingestion_pipeline?.queue_depth?.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-[10px] uppercase">Total Ingested</div>
              <div className="text-xl font-bold text-cyan-400 mt-0.5">
                {pipelineStats.ingestion_pipeline?.total_ingested?.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-[10px] uppercase">Deduplicated Events</div>
              <div className="text-xl font-bold text-amber-400 mt-0.5">
                {pipelineStats.ingestion_pipeline?.total_deduplicated?.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-slate-400 text-[10px] uppercase">Cache Hit Ratio</div>
              <div className="text-xl font-bold text-emerald-400 mt-0.5">
                {pipelineStats.cache?.hit_ratio_pct}%
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Regional Threat Corridors */}
      <div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-500" />
          <span>Active Coastal Threat Corridors</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {threats.map((t) => (
            <div
              key={t.corridor_id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                  {t.corridor_id}
                </span>
                <span className={cn(
                  'px-2 py-0.5 text-[10px] font-mono font-bold rounded-full uppercase',
                  t.current_activity_level === 'ELEVATED' && 'bg-rose-500/10 text-rose-500 border border-rose-500/20',
                  t.current_activity_level === 'MODERATE' && 'bg-amber-500/10 text-amber-500 border border-amber-500/20',
                  t.current_activity_level === 'NORMAL' && 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                )}>
                  {t.current_activity_level}
                </span>
              </div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                {t.name}
              </h4>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1 text-slate-500">
                <div>
                  <span className="text-[10px] block text-slate-400">Max Wind</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{t.max_sustained_wind_ms} m/s</span>
                </div>
                <div>
                  <span className="text-[10px] block text-slate-400">Sensors</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{t.monitored_stations} active</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Oracle Truth Engine Adjudication Card */}
      {truthResult && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-purple-500" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Multi-Oracle Bayesian Consensus Adjudication
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Weighted multi-station consensus with 95% Bayesian credible interval and outlier rejection.
              </p>
            </div>
            <span className="px-3 py-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 rounded-xl text-xs font-mono font-bold">
              {truthResult.consensus_status}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-mono">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Weighted Mean Wind</div>
              <div className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-0.5">
                {truthResult.weighted_mean_wind_ms} m/s
              </div>
              <span className="text-[10px] text-slate-500">Threshold: {truthResult.threshold_ms} m/s</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">Standard Deviation</div>
              <div className="text-xl font-bold text-emerald-500 mt-0.5">
                {truthResult.standard_deviation_ms} m/s
              </div>
              <span className="text-[10px] text-slate-500">{truthResult.uncertainty_level}</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">95% Credible Interval</div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                [{truthResult.credible_interval_95_pct?.lower_ms} - {truthResult.credible_interval_95_pct?.upper_ms}] m/s
              </div>
              <span className="text-[10px] text-slate-500">Confidence: {(truthResult.confidence_score * 100).toFixed(0)}%</span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
              <div className="text-slate-400 text-[10px] uppercase font-bold">HITL Escalation</div>
              <div className={cn(
                'text-sm font-bold mt-1',
                truthResult.escalate_to_hitl ? 'text-amber-500' : 'text-emerald-500'
              )}>
                {truthResult.escalate_to_hitl ? 'ARBITRATION REQUIRED' : 'AUTO-RESOLVED'}
              </div>
              <span className="text-[10px] text-slate-500">Conflict: {truthResult.boundary_conflict_detected ? 'YES' : 'NO'}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ClimateIntelligence;
