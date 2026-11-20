'use client';

import React, { useState } from 'react';
import { Shield, ArrowRight, Zap, CheckCircle2, Search, Filter } from 'lucide-react';
import { POLICY_TYPES, PolicyTypeConfig } from '@/lib/policyTypes';
import { cn } from '@/lib/utils';

interface PolicyCatalogProps {
  onSelectPolicy: (policyKey: string) => void;
  isDemo?: boolean;
}

export function PolicyCatalog({ onSelectPolicy, isDemo = false }: PolicyCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const categories = ['ALL', 'NAT-CAT', 'TRAVEL', 'AGRI', 'HEALTH', 'BUSINESS'];

  const filteredPolicies = Object.entries(POLICY_TYPES).filter(([key, policy]) => {
    const matchesCategory = selectedCategory === 'ALL' || policy.category === selectedCategory;
    const matchesSearch = policy.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          policy.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header and Filter Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white flex items-center gap-3">
            <span className="w-1.5 h-8 bg-gradient-to-b from-blue-500 to-cyan-500 rounded-full" />
            Policy Marketplace
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Algorithmic parametric coverage powered by real-time oracle verification
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search coverage types..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={cn(
              'px-4 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 border',
              selectedCategory === cat
                ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                : 'bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-blue-400'
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredPolicies.map(([key, policy]) => {
          const Icon = policy.icon;
          return (
            <div
              key={key}
              className="group relative bg-white dark:bg-slate-900/90 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between hover:border-blue-500 hover:shadow-xl transition-all duration-300"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm"
                    style={{ backgroundColor: `${policy.color}15` }}
                  >
                    <Icon className="h-6 w-6" style={{ color: policy.color }} />
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md text-slate-600 dark:text-slate-300">
                    {policy.category}
                  </span>
                </div>

                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2 group-hover:text-blue-500 transition-colors">
                  {policy.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 mb-4 leading-relaxed">
                  {policy.description}
                </p>

                <div className="space-y-2 mb-6 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Parametric Trigger</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-200">
                      {policy.condition} {policy.threshold} {policy.unit}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Max Payout</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {policy.coverage} ADA
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-500">
                    <span>Duration</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {policy.duration}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <button
                  onClick={() => onSelectPolicy(key)}
                  className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center gap-2 shadow-md hover:shadow-blue-500/20 transition-all active:scale-[0.98]"
                >
                  <Zap className="h-4 w-4" />
                  <span>Configure & Purchase</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PolicyCatalog;
