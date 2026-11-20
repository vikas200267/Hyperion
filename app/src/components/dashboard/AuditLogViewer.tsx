'use client';

import React, { useState, useEffect } from 'react';
import {
  FileText, RefreshCw, Shield, AlertTriangle, CheckCircle2,
  Clock, ChevronDown
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface AuditEntry {
  id: string;
  event: string;
  entity_type: string;
  entity_id: string | null;
  details: string;
  timestamp: string;
}

export function AuditLogViewer() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<string | null>(null);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/audit-logs?limit=100');
      if (res.ok) {
        setLogs(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, []);

  const eventColor = (event: string) => {
    if (event.includes('CREATED')) return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20';
    if (event.includes('APPROVED') || event.includes('PAID')) return 'text-blue-500 bg-blue-500/10 border-blue-500/20';
    if (event.includes('REJECTED') || event.includes('CANCELLED')) return 'text-rose-500 bg-rose-500/10 border-rose-500/20';
    if (event.includes('DISPUTED') || event.includes('EXPIRED')) return 'text-amber-500 bg-amber-500/10 border-amber-500/20';
    return 'text-slate-500 bg-slate-500/10 border-slate-500/20';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <span className="w-1.5 h-8 bg-gradient-to-b from-blue-500 to-purple-500 rounded-full" />
            Audit Trail
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Immutable record of every policy, claim, and system event
          </p>
        </div>
        <button
          onClick={fetchLogs}
          disabled={loading}
          className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all"
        >
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm overflow-hidden">
        {loading && logs.length === 0 ? (
          <div className="py-12 flex justify-center text-slate-400 text-xs font-mono">
            Loading audit logs...
          </div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs font-mono">
            No audit entries yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {logs.map((entry) => (
              <div key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <button
                  onClick={() => setExpanded(expanded === entry.id ? null : entry.id)}
                  className="w-full px-5 py-3 flex items-center gap-4 text-left"
                >
                  <span className={cn(
                    'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border shrink-0',
                    eventColor(entry.event)
                  )}>
                    {entry.event}
                  </span>
                  <span className="text-xs text-slate-500 font-mono shrink-0">
                    {entry.entity_type}/{(entry.entity_id || '').slice(0, 8)}
                  </span>
                  <span className="text-xs text-slate-400 ml-auto font-mono shrink-0">
                    {new Date(entry.timestamp).toLocaleString()}
                  </span>
                  <ChevronDown className={cn(
                    'h-3.5 w-3.5 text-slate-400 transition-transform shrink-0',
                    expanded === entry.id && 'rotate-180'
                  )} />
                </button>
                {expanded === entry.id && (
                  <div className="px-5 pb-4">
                    <pre className="text-[11px] font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl overflow-x-auto whitespace-pre-wrap break-words">
                      {(() => {
                        try { return JSON.stringify(JSON.parse(entry.details), null, 2); }
                        catch { return entry.details; }
                      })()}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default AuditLogViewer;
