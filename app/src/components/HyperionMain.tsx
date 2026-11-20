'use client';

import React, { useState, useEffect } from 'react';
import { 
  Shield, Wallet, LogOut, Sparkles, LayoutGrid, FileText, 
  CloudSun, Cpu, ShoppingBag, AlertCircle, Clock 
} from 'lucide-react';
import { usePhase5Wallet } from '@/context/WalletProvider';
import { useToast } from '@/hooks/use-toast';
import { Toaster } from '@/components/ui/toaster';
import { useWebSocket, WSLifecycleEvent } from '@/hooks/use-websocket';
import { LoginPage } from './LoginPage';
import { WalletConnect } from './WalletConnect';
import { PolicyCatalog } from './dashboard/PolicyCatalog';
import { PolicyPurchaseModal } from './dashboard/PolicyPurchaseModal';
import { MyPolicies } from './dashboard/MyPolicies';
import { ClaimPanel } from './dashboard/ClaimPanel';
import { WeatherMonitor } from './dashboard/WeatherMonitor';
import { AgentSwarmStatus } from './dashboard/AgentSwarmStatus';
import { DataFreshnessIndicator } from './dashboard/DataFreshnessIndicator';
import { BasisRiskViewer } from './dashboard/BasisRiskViewer';
import { TrustDashboard } from './dashboard/TrustDashboard';
import { RiskTwinViewer } from './dashboard/RiskTwinViewer';
import { ClimateIntelligence } from './dashboard/ClimateIntelligence';
import { AuditLogViewer } from './dashboard/AuditLogViewer';

export type DashboardView = 'POLICIES' | 'MARKETPLACE' | 'CLAIMS' | 'WEATHER' | 'SWARM' | 'BASIS_RISK' | 'RISK_TWIN' | 'CLIMATE' | 'TRUST' | 'AUDIT';

export default function HyperionMain() {
  const { connected, walletAddress, disconnectWallet } = usePhase5Wallet();
  const { toast } = useToast();

  // Mode: demo or live
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<DashboardView>('POLICIES');

  // Real-time toast notifications for WebSocket lifecycle push events
  useWebSocket({
    onLifecycleEvent: (evt: WSLifecycleEvent) => {
      switch (evt.type) {
        case 'POLICY_CREATED':
          toast({
            title: 'Policy Created',
            description: `Policy #${evt.policy_id?.slice(0, 8)} (${evt.policy_type}) activated. Coverage: ${evt.coverage} ADA.`,
          });
          break;
        case 'POLICY_CANCELLED':
          toast({
            title: 'Policy Cancelled',
            description: `Policy #${evt.policy_id?.slice(0, 8)} cancelled. Refund: ${evt.refund_amount} ADA.`,
          });
          break;
        case 'CLAIM_SUBMITTED':
          toast({
            title: 'Claim Submitted',
            description: `Claim filed for Policy #${evt.policy_id?.slice(0, 8)}. Payout target: ${evt.payout_amount} ADA.`,
          });
          break;
        case 'CLAIM_APPROVED':
          toast({
            title: 'Claim Approved & Disbursed',
            description: `Claim #${evt.claim_id?.slice(0, 8)} approved! Payout of ${evt.payout_amount} ADA disbursed.`,
          });
          break;
        case 'CLAIM_DISPUTED':
          toast({
            title: 'Claim Disputed',
            description: `Dispute filed for Claim #${evt.claim_id?.slice(0, 8)}. Routed to forensic arbitration.`,
          });
          break;
      }
    },
  });

  // Modal & Selection State
  const [selectedPolicyKey, setSelectedPolicyKey] = useState<string | null>(null);
  const [claimPolicy, setClaimPolicy] = useState<any | null>(null);

  // If user connects real wallet, exit demo mode automatically
  useEffect(() => {
    if (connected) {
      setIsDemoMode(false);
    }
  }, [connected]);

  // Show login if not connected and not in demo mode
  if (!connected && !isDemoMode) {
    return <LoginPage onDemoLogin={() => setIsDemoMode(true)} />;
  }

  const handleLogout = () => {
    if (connected) {
      disconnectWallet();
    }
    setIsDemoMode(false);
  };

  const navItems = [
    { id: 'POLICIES', label: 'My Policies', icon: Shield },
    { id: 'MARKETPLACE', label: 'Marketplace', icon: ShoppingBag },
    { id: 'CLAIMS', label: 'Claims Adjudication', icon: FileText },
    { id: 'WEATHER', label: 'Weather Telemetry', icon: CloudSun },
    { id: 'SWARM', label: 'Sentinel Swarm', icon: Cpu },
    { id: 'BASIS_RISK', label: 'Basis-Risk Intelligence', icon: Sparkles },
    { id: 'RISK_TWIN', label: 'Risk Twin Simulation', icon: Sparkles },
    { id: 'CLIMATE', label: 'Climate & Truth Engine', icon: Shield },
    { id: 'TRUST', label: 'Trust & Proof Engine', icon: Shield },
    { id: 'AUDIT', label: 'Audit Trail', icon: Clock },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      {/* Demo Mode Banner */}
      {isDemoMode && !connected && (
        <div className="bg-purple-600 text-white px-4 py-2.5 text-xs font-bold flex items-center justify-between shadow-md">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-purple-200 animate-pulse" />
            <span>
              <strong>DEMO MODE ACTIVE:</strong> Exploring with test state and simulated transactions. No real funds required.
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setIsDemoMode(false)}
              className="bg-white/20 hover:bg-white/30 text-white text-[11px] font-mono px-3 py-1 rounded-md transition-all"
            >
              Connect Real Wallet →
            </button>
          </div>
        </div>
      )}

      {/* Main Header */}
      <header className="bg-white/90 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 text-white rounded-xl shadow-md">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white uppercase">
                Hyperion
              </h1>
              <p className="text-[10px] font-mono text-slate-500 uppercase tracking-wider">
                Parametric Insurance Protocol
              </p>
            </div>
          </div>

          {/* Wallet / Session Controls */}
          <div className="flex items-center gap-3">
            {connected ? (
              <WalletConnect />
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold px-2.5 py-1 bg-purple-500/10 text-purple-600 dark:text-purple-400 rounded-lg border border-purple-500/20">
                  Demo Session
                </span>
                <button
                  onClick={() => setIsDemoMode(false)}
                  className="text-xs font-bold px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-all"
                >
                  Connect Wallet
                </button>
              </div>
            )}

            <button
              onClick={handleLogout}
              className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all"
              title="Logout session"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Navigation Sub-Header */}
      <nav className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex gap-2 overflow-x-auto py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveView(item.id as DashboardView);
                  if (item.id !== 'CLAIMS') setClaimPolicy(null);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200 whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Dynamic View Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeView === 'POLICIES' && (
          <MyPolicies
            onOpenClaim={(policy) => {
              setClaimPolicy(policy);
              setActiveView('CLAIMS');
            }}
            onBrowseMarketplace={() => setActiveView('MARKETPLACE')}
            isDemo={isDemoMode && !connected}
          />
        )}

        {activeView === 'MARKETPLACE' && (
          <PolicyCatalog
            onSelectPolicy={(key) => setSelectedPolicyKey(key)}
            isDemo={isDemoMode && !connected}
          />
        )}

        {activeView === 'CLAIMS' && (
          <ClaimPanel
            selectedPolicy={claimPolicy}
            onClose={() => setClaimPolicy(null)}
            isDemo={isDemoMode && !connected}
          />
        )}

        {activeView === 'WEATHER' && (
          <WeatherMonitor isDemo={isDemoMode && !connected} />
        )}

        {activeView === 'SWARM' && (
          <AgentSwarmStatus isDemo={isDemoMode && !connected} />
        )}

        {activeView === 'BASIS_RISK' && (
          <BasisRiskViewer />
        )}

        {activeView === 'RISK_TWIN' && (
          <RiskTwinViewer />
        )}

        {activeView === 'CLIMATE' && (
          <ClimateIntelligence />
        )}

        {activeView === 'TRUST' && (
          <TrustDashboard />
        )}

        {activeView === 'AUDIT' && (
          <AuditLogViewer />
        )}
      </main>

      {/* Policy Purchase Modal */}
      <PolicyPurchaseModal
        policyKey={selectedPolicyKey}
        isOpen={!!selectedPolicyKey}
        onClose={() => setSelectedPolicyKey(null)}
        onSuccess={() => {
          setActiveView('POLICIES');
        }}
        isDemo={isDemoMode && !connected}
      />

      {/* Real-time Notification Toaster */}
      <Toaster />
    </div>
  );
}
