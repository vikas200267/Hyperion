'use client';

import React, { useState, useEffect } from 'react';
import { 
  Wind, CloudRain, Compass, Thermometer, Droplets, 
  RefreshCw, MapPin, Gauge, AlertCircle, ShieldAlert
} from 'lucide-react';
import { DataFreshnessIndicator } from './DataFreshnessIndicator';
import { useWebSocket } from '@/hooks/use-websocket';
import { cn } from '@/lib/utils';

interface WeatherMonitorProps {
  isDemo?: boolean;
}

export function WeatherMonitor({ isDemo = false }: WeatherMonitorProps) {
  const { weatherData: wsWeather, pollWeather } = useWebSocket();

  const [selectedCity, setSelectedCity] = useState({
    name: 'Miami Beach, FL',
    lat: 25.7617,
    lon: -80.1918,
  });

  const [weather, setWeather] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const cities = [
    { name: 'Miami Beach, FL', lat: 25.7617, lon: -80.1918 },
    { name: 'Key West, FL', lat: 24.5551, lon: -81.7800 },
    { name: 'Tampa Bay, FL', lat: 27.9506, lon: -82.4572 },
    { name: 'New Orleans, LA', lat: 29.9511, lon: -90.0715 },
    { name: 'San Juan, PR', lat: 18.4655, lon: -66.1057 },
  ];

  const fetchWeather = async (lat: number, lon: number) => {
    try {
      setLoading(true);
      setError(null);

      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
      const data = await res.json();

      if (data.status === 'UNAVAILABLE' || !res.ok) {
        setError(data.error || 'Live weather feed temporarily unavailable');
      }

      setWeather(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to connect to weather feed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWeather(selectedCity.lat, selectedCity.lon);
  }, [selectedCity]);

  // Sync WS weather if matches coordinate
  useEffect(() => {
    if (wsWeather) {
      setWeather(wsWeather);
      setLoading(false);
    }
  }, [wsWeather]);

  const windMps = weather?.wind_speed ?? 0;
  const windMph = (windMps * 2.23694).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              Meteorological Telemetry
            </h2>
            <DataFreshnessIndicator
              timestamp={weather?.timestamp}
              isDemo={isDemo}
              isUnavailable={!!error || weather?.status === 'UNAVAILABLE'}
              label="Atmospheric Sensor"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time multi-source weather observations for parametric insurance trigger evaluation
          </p>
        </div>

        {/* City Selectors */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {cities.map((c) => (
            <button
              key={c.name}
              onClick={() => setSelectedCity(c)}
              className={cn(
                'px-3 py-1.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap',
                selectedCity.name === c.name
                  ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:border-slate-400'
              )}
            >
              <MapPin className="inline-block w-3 h-3 mr-1" />
              {c.name.split(',')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Main Meteorological Card */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 border border-slate-800 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-slate-400 text-xs font-mono uppercase tracking-wider mb-1">
              <MapPin className="h-4 w-4 text-blue-400" />
              <span>{selectedCity.name} · {selectedCity.lat.toFixed(4)}°N, {Math.abs(selectedCity.lon).toFixed(4)}°W</span>
            </div>
            <h3 className="text-3xl font-black text-white">
              {weather?.description ? weather.description.toUpperCase() : 'MONITORING STATION ACTIVE'}
            </h3>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => fetchWeather(selectedCity.lat, selectedCity.lon)}
              disabled={loading}
              className="p-3 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-2xl transition-all"
              title="Refresh meteorological observation"
            >
              <RefreshCw className={cn('h-5 w-5 text-blue-400', loading && 'animate-spin')} />
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 pt-6">
          {/* Wind Speed */}
          <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Sustained Wind</span>
              <Wind className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="text-3xl font-black font-mono text-cyan-400">
              {windMps.toFixed(1)} <span className="text-xs text-slate-400 font-sans">m/s</span>
            </div>
            <div className="text-xs font-mono text-slate-400 mt-1">
              ≈ {windMph} mph
            </div>
          </div>

          {/* Temperature */}
          <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Temperature</span>
              <Thermometer className="h-4 w-4 text-amber-400" />
            </div>
            <div className="text-3xl font-black font-mono text-amber-400">
              {weather?.temperature ? weather.temperature.toFixed(1) : '--'} <span className="text-xs text-slate-400 font-sans">°C</span>
            </div>
            <div className="text-xs font-mono text-slate-400 mt-1">
              {weather?.temperature ? ((weather.temperature * 9) / 5 + 32).toFixed(1) : '--'} °F
            </div>
          </div>

          {/* Humidity */}
          <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Humidity</span>
              <Droplets className="h-4 w-4 text-blue-400" />
            </div>
            <div className="text-3xl font-black font-mono text-blue-400">
              {weather?.humidity ?? '--'} <span className="text-xs text-slate-400 font-sans">%</span>
            </div>
            <div className="text-xs font-mono text-slate-400 mt-1">
              Relative humidity
            </div>
          </div>

          {/* Pressure & Source */}
          <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-4">
            <div className="flex items-center justify-between text-slate-400 text-xs font-bold uppercase mb-2">
              <span>Barometric</span>
              <Gauge className="h-4 w-4 text-purple-400" />
            </div>
            <div className="text-3xl font-black font-mono text-purple-400">
              {weather?.pressure ?? '1013'} <span className="text-xs text-slate-400 font-sans">hPa</span>
            </div>
            <div className="text-xs font-mono text-slate-400 mt-1">
              Source: {weather?.source || 'OpenWeather / NOAA'}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-6 p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-xs text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default WeatherMonitor;
