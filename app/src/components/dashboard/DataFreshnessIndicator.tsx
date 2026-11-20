'use client';

import React, { useEffect, useState } from 'react';
import { Wifi, AlertCircle, RefreshCw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export type FreshnessStatus = 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'DEMO';

interface DataFreshnessIndicatorProps {
  timestamp?: number | string | Date | null;
  isDemo?: boolean;
  isUnavailable?: boolean;
  statusOverride?: FreshnessStatus;
  label?: string;
  className?: string;
  showAge?: boolean;
}

export function DataFreshnessIndicator({
  timestamp,
  isDemo = false,
  isUnavailable = false,
  statusOverride,
  label,
  className,
  showAge = true,
}: DataFreshnessIndicatorProps) {
  const [now, setNow] = useState<number>(Date.now());

  // Tick every 5 seconds to update freshness calculation
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  // Compute freshness
  let status: FreshnessStatus = 'LIVE';
  let ageSeconds: number | null = null;

  if (statusOverride) {
    status = statusOverride;
  } else if (isDemo) {
    status = 'DEMO';
  } else if (isUnavailable || !timestamp) {
    status = 'UNAVAILABLE';
  } else {
    const timeMs = typeof timestamp === 'number'
      ? (timestamp < 1e11 ? timestamp * 1000 : timestamp)
      : new Date(timestamp).getTime();

    if (isNaN(timeMs)) {
      status = 'UNAVAILABLE';
    } else {
      ageSeconds = Math.max(0, Math.floor((now - timeMs) / 1000));
      if (ageSeconds < 60) {
        status = 'LIVE';
      } else if (ageSeconds <= 300) {
        status = 'STALE';
      } else {
        status = 'UNAVAILABLE';
      }
    }
  }

  const badgeConfig = {
    LIVE: {
      dot: 'bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse',
      bg: 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300',
      text: 'LIVE',
      icon: <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
    },
    STALE: {
      dot: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
      bg: 'bg-amber-950/70 border-amber-500/40 text-amber-300',
      text: 'STALE',
      icon: <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
    },
    UNAVAILABLE: {
      dot: 'bg-rose-500 shadow-[0_0_8px_#f43f5e]',
      bg: 'bg-rose-950/70 border-rose-500/40 text-rose-300',
      text: 'UNAVAILABLE',
      icon: <AlertCircle className="w-3 h-3 text-rose-400" />
    },
    DEMO: {
      dot: 'bg-purple-400 shadow-[0_0_8px_#c084fc]',
      bg: 'bg-purple-950/70 border-purple-500/40 text-purple-300',
      text: 'DEMO',
      icon: <Sparkles className="w-3 h-3 text-purple-400" />
    }
  };

  const current = badgeConfig[status];

  const formatAge = (s: number) => {
    if (s < 60) return `${s}s ago`;
    const m = Math.floor(s / 60);
    return `${m}m ago`;
  };

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border backdrop-blur-md transition-all duration-300',
        current.bg,
        className
      )}
      title={ageSeconds !== null ? `Data age: ${ageSeconds} seconds` : status}
    >
      <span className={cn('w-2 h-2 rounded-full', current.dot)} />
      <span>{current.text}</span>
      {label && <span className="text-slate-400 font-sans font-medium">({label})</span>}
      {showAge && ageSeconds !== null && status !== 'DEMO' && (
        <span className="text-[10px] text-slate-400">· {formatAge(ageSeconds)}</span>
      )}
    </div>
  );
}

export default DataFreshnessIndicator;
