'use client';

import React, { useState, useEffect } from 'react';
import { 
  Activity, ShieldAlert, Cpu, Sparkles, TrendingDown, 
  MapPin, RefreshCw, BarChart3, Lock, Zap 
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function RiskTwinViewer() {
  const [lat, setLat] = useState<number>(25.7617);
  const [lon, setLon] = useState<number>(-80.1918);
  const [locationName, setLocationName] = useState<string>('Miami Beach Coastal Zone');
  const [assetValue, setAssetValue] = useState<number>(100000);
  const [coverageLimit, setCoverageLimit] = useState<number>(25000);
  const [threshold, setThreshold] = useState<number>(28.0);
  const [iterations, setIterations] = useState<number>(2500);

  const [loading, setLoading] = useState<boolean>(false);
  const [simResult, setSimResult] = useState<any>(null);

  const presets = [
    { name: 'Miami Beach Coastal Zone', lat: 25.7617, lon: -80.1918 },
    { name: 'Key West Outer Shelf', lat: 24.5551, lon: -81.7800 },
    { name: 'Tampa Bay Estuary', lat: 27.9506, lon: -82.4572 },
    { name: 'New Orleans River Corridor', lat: 29.9511, lon: -90.0715 },
    { name: 'San Juan Coastal Strip', lat: 18.4655, lon: -66.1057 },
  ];

  const runSimulation = async (targetLat: number, targetLon: number) => {
    try {
      setLoading(true);
      const res = await fetch('/api/climate/risk-twin/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: targetLat,
          longitude: targetLon,
          asset_value_ada: assetValue,
          coverage_limit_ada: coverageLimit,
          threshold_ms: threshold,
          iterations: iterations,
        }),
      });
      const data = await res.json();
      setSimResult(data);
    } catch (err) {
      console.error('Failed to run Risk Twin simulation:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSimulation(lat, lon);
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <span className="w-1.5 h-8 bg-gradient-to-b from-cyan-500 to-blue-600 rounded-full" />
            Hyperion Risk Twin Engine
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Physics-informed digital twin: Holland wind profile decay, Gumbel extreme value returns, and Monte Carlo tail-risk modeling.
          </p>
        </div>
        <button
          onClick={() => runSimulation(lat, lon)}
          disabled={loading}
          className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-2 transition-all self-start md:self-auto"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          <span>Execute Simulation</span>
        </button>
      </div>

      {/* Preset Selector */}
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button
            key={p.name}
            onClick={() => {
              setLocationName(p.name);
              setLat(p.lat);
              setLon(p.lon);
              runSimulation(p.lat, p.lon);
            }}
            className={cn(
              'px-3 py-1.5 text-xs font-bold rounded-xl border transition-all',
              lat === p.lat && lon === p.lon
                ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-800 hover:border-blue-400'
            )}
          >
            {p.name}
          </button>
        ))}
      </div>

      {/* Metrics Cards Grid */}
      {simResult && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-400">Trigger Probability</span>
              <div className="text-3xl font-black font-mono text-blue-600 dark:text-blue-400 mt-1">
                {simResult.annual_trigger_probability_pct}%
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Annual exceedance probability</p>
            </div>

            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-400">Expected Annual Loss</span>
              <div className="text-3xl font-black font-mono text-emerald-500 mt-1">
                {simResult.expected_annual_loss_ada.toLocaleString()} ADA
              </div>
              <p className="text-[11px] text-slate-500 mt-1">Pure actuarial risk burn rate</p>
            </div>

            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-400">Solvency II VaR (99.5%)</span>
              <div className="text-3xl font-black font-mono text-purple-500 mt-1">
                {simResult.solvency_var_99_5_ada.toLocaleString()} ADA
              </div>
              <p className="text-[11px] text-slate-500 mt-1">1-in-200 year extreme loss threshold</p>
            </div>

            <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm">
              <span className="text-[10px] font-mono uppercase font-bold text-slate-400">Capital Reserve Buffer</span>
              <div className="text-3xl font-black font-mono text-amber-500 mt-1">
                {simResult.recommended_solvency_buffer_ada.toLocaleString()} ADA
              </div>
              <p className="text-[11px] text-slate-500 mt-1">TVaR + 15% statutory safety cushion</p>
            </div>
          </div>

          {/* Wind Field Decay & Holland Profile Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-500" />
              <span>Holland Hurricane Wind Decay Gradient V(r)</span>
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Gradient wind velocity decay as a function of radial distance from cyclone eye center.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {simResult.wind_gradient_profile_sample?.map((sample: any) => (
                <div key={sample.distance_km} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-center">
                  <div className="text-[10px] font-mono text-slate-400 uppercase font-bold">{sample.distance_km} km Radius</div>
                  <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-1">
                    {sample.wind_speed_ms} m/s
                  </div>
                  <span className="text-[10px] text-slate-500">{(sample.wind_speed_ms * 2.237).toFixed(1)} mph</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default RiskTwinViewer;
