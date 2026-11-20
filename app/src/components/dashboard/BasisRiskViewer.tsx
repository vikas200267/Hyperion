'use client';

import React, { useState, useEffect } from 'react';
import { 
  Target, Compass, AlertCircle, CheckCircle2, TrendingDown, 
  MapPin, Shield, HelpCircle, ArrowRight, RefreshCw 
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function BasisRiskViewer() {
  const [lat, setLat] = useState<number>(25.7617);
  const [lon, setLon] = useState<number>(-80.1918);
  const [threshold, setThreshold] = useState<number>(25.0);
  const [assetType, setAssetType] = useState<string>('residential_structure');
  const [loading, setLoading] = useState<boolean>(false);
  const [data, setData] = useState<any>(null);

  const evaluate = async (targetLat: number, targetLon: number, thresh: number) => {
    try {
      setLoading(true);
      const res = await fetch('/api/risk/basis-risk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: targetLat,
          longitude: targetLon,
          threshold_ms: thresh,
          asset_type: assetType,
        }),
      });
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error('Failed to evaluate basis risk:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    evaluate(lat, lon, threshold);
  }, []);

  const presets = [
    { name: 'Miami Beach Coast (Zone A)', lat: 25.7617, lon: -80.1918 },
    { name: 'Key West (Maritime Outer)', lat: 24.5551, lon: -81.7800 },
    { name: 'Tampa Bay (Inland Shift)', lat: 27.9506, lon: -82.4572 },
    { name: 'New Orleans River Corridor', lat: 29.9511, lon: -90.0715 },
  ];

  const metrics = data?.basis_risk_metrics;
  const station = data?.nearest_reporting_station;
  const recommendations = data?.optimization_recommendations;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
          <span className="w-1.5 h-8 bg-gradient-to-b from-purple-500 to-indigo-500 rounded-full" />
          Basis-Risk Intelligence Engine
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Mathematically modeling and minimizing the gap between meteorological station index readings and actual property damage.
        </p>
      </div>

      {/* Preset Selector */}
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.name}
            onClick={() => {
              setLat(p.lat);
              setLon(p.lon);
              evaluate(p.lat, p.lon, threshold);
            }}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-lg border transition-all',
              lat === p.lat && lon === p.lon
                ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-800 hover:border-purple-400'
            )}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Metric 1: Composite Basis Risk Score */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-500 mb-2">
              <span>Basis Risk Index</span>
              <Target className="h-4 w-4 text-purple-500" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-black text-slate-900 dark:text-white font-mono">
                {metrics?.basis_risk_score ?? '--'}
              </span>
              <span className="text-xs text-slate-400">/ 100</span>
            </div>
            <div className="mt-3">
              <span className={cn(
                'inline-block px-2.5 py-1 text-xs font-bold rounded-md uppercase tracking-wider',
                metrics?.rating === 'MINIMAL' && 'bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-400',
                metrics?.rating === 'MODERATE' && 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400',
                metrics?.rating === 'ELEVATED' && 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
                metrics?.rating === 'HIGH' && 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400'
              )}>
                {metrics?.rating ?? 'CALCULATING'} RISK
              </span>
              <p className="text-xs text-slate-500 mt-2">
                {metrics?.rating_description ?? 'Evaluating spatial distance attenuation...'}
              </p>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-between text-xs">
            <span className="text-slate-500">Spatial Correlation (r):</span>
            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
              {metrics?.spatial_correlation_r ? `${(metrics.spatial_correlation_r * 100).toFixed(1)}%` : '--'}
            </span>
          </div>
        </div>

        {/* Metric 2: Nearest Meteorological Station */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-500 mb-2">
              <span>Anchor Station</span>
              <Compass className="h-4 w-4 text-blue-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {station?.station_name ?? 'Detecting station...'}
            </h3>
            <p className="text-xs font-mono text-slate-500 mt-1">
              Station ID: {station?.station_id ?? '--'}
            </p>

            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Asset-to-Station Distance:</span>
                <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                  {station?.distance_km ?? '--'} km
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Elevation Differential:</span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                  {station?.elevation_delta_m ? `${station.elevation_delta_m > 0 ? '+' : ''}${station.elevation_delta_m} m` : '--'}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500">Multi-Station Mesh:</span>
                <span className="font-mono font-bold text-green-600 dark:text-green-400">
                  Active (3 Providers)
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
            Certified NOAA / National Hurricane Center station reporting.
          </div>
        </div>

        {/* Metric 3: Optimization & Offsets */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-slate-500 mb-2">
              <span>Basis Risk Mitigation</span>
              <Shield className="h-4 w-4 text-emerald-500" />
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              Actuarial Calibration
            </h3>

            <div className="space-y-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                <div className="text-[11px] text-slate-500">Configured Trigger:</div>
                <div className="text-sm font-mono font-bold text-slate-800 dark:text-slate-200">
                  {threshold} m/s ({(threshold * 2.237).toFixed(1)} mph)
                </div>
              </div>

              <div className="p-3 bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/50 rounded-xl">
                <div className="text-[11px] text-purple-700 dark:text-purple-300 font-bold">
                  Recommended Calibrated Trigger:
                </div>
                <div className="text-base font-mono font-black text-purple-600 dark:text-purple-400">
                  {recommendations?.recommended_optimized_threshold_ms ?? threshold} m/s
                </div>
                <div className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-1">
                  Adjusted by -{recommendations?.suggested_offset_ms ?? '0.00'} m/s to account for distance decay.
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => evaluate(lat, lon, threshold)}
            disabled={loading}
            className="mt-4 w-full py-2 px-3 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-800 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-2"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
            Recalculate Calibration
          </button>
        </div>
      </div>
    </div>
  );
}
