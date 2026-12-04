'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraMascot } from '@/components/VeyraMascot';
import { apiRequest, getStoredAuthToken, setStoredAuthToken } from '@/lib/api';

interface BusinessRow {
  id: string;
  name: string;
  operating_denomination: 'NGN' | 'USD';
  agent_paused: boolean;
  status: string;
  wallet_address?: string | null;
}

interface ReceivableRow {
  id: string;
  debtor_name: string;
  debtor_phone?: string | null;
  original_amount_minor: string;
  outstanding_amount_minor: string;
  denomination: 'NGN' | 'USD';
  due_date: string;
  preferred_settlement_asset: 'cNGN' | 'USDT';
  status: string;
  description?: string;
}

interface PriorityRow {
  receivableId: string;
  debtorName: string;
  outstandingFormatted: string;
  denomination: string;
  daysOverdue: number;
  status: string;
  priorityScore: number;
  priorityTier: string;
  explainableFactors: string[];
}

interface TreasuryOverview {
  walletAddress: string;
  chainId: number;
  explorerUrl: string;
  asOf: string;
  verifiedOnChainBalances: {
    cNGN: { formatted: string; raw: string };
    USDT: { formatted: string; raw: string };
    CELO: { formatted: string; raw: string };
  };
  internalLedgerBalances: {
    cNGN: { formatted: string };
    USDT: { formatted: string };
  };
  reconciliationDrift: { cNGN: string; USDT: string };
  pendingConversions: Array<Record<string, unknown>>;
}

interface ForecastBriefing {
  operatingDenomination: 'NGN' | 'USD';
  asOf: string;
  horizon: string;
  scenario: string;
  confidenceLabel: string;
  caveat: string;
  verifiedTreasuryBalances: {
    walletProvisioned: boolean;
    walletAddress: string | null;
    cNGN: string;
    USDT: string;
    operatingAssetVerified: string;
  };
  receivablesSummary: {
    totalUnpaidOutstanding: string;
    overdueUnpaid: string;
    dueWithinHorizon: string;
    promisedInflowsSeparate: string;
    disputedExcludedFromForecast: string;
  };
  recordedObligationsInHorizon: string;
  forecastEstimate: {
    estimatedInflows: string;
    estimatedNetPosition: string;
  };
}

interface AuditRow {
  id: string;
  actor_type: string;
  event_type: string;
  entity_type: string;
  reason: string;
  policy_version: number | null;
  created_at: string;
}

interface PermissionRow {
  id: string;
  permission_type: string;
  session_public_key: string;
  status: string;
  expires_at: string;
  grant_tx_hash?: string | null;
}

function formatMinor(minorStr: string, denom: 'NGN' | 'USD') {
  const num = Number(minorStr) / 100;
  const sym = denom === 'NGN' ? '₦' : '$';
  return `${sym}${num.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [bootLoading, setBootLoading] = useState(true);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Scoped workspace state
  const [receivables, setReceivables] = useState<ReceivableRow[]>([]);
  const [priorities, setPriorities] = useState<PriorityRow[]>([]);
  const [treasury, setTreasury] = useState<TreasuryOverview | null>(null);
  const [forecast, setForecast] = useState<ForecastBriefing | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [horizon, setHorizon] = useState<'today' | '7d' | '30d' | '90d'>('30d');
  const [scenario, setScenario] = useState<'conservative' | 'expected' | 'optimistic'>('expected');

  // Agent chat state
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatLog, setChatLog] = useState<Array<{ role: 'owner' | 'veyra'; text: string }>>([]);

  // Receivable creation + CSV preview
  const [showAddRecv, setShowAddRecv] = useState(false);
  const [newDebtor, setNewDebtor] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newDueDate, setNewDueDate] = useState('2026-12-15');
  const [newContact, setNewContact] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvPreview, setCsvPreview] = useState<{
    validCount: number;
    invalidCount: number;
    duplicateCount: number;
    validRows: Array<{ rowNumber: number; normalized: Record<string, unknown> }>;
  } | null>(null);

  // FX Preview state
  const [fxSource, setFxSource] = useState<'USDT' | 'cNGN'>('USDT');
  const [fxAmount, setFxAmount] = useState('5');
  const [fxResult, setFxResult] = useState<{
    estimatedOutputFormatted: string;
    feeBps: number;
    policyDecision: { decision: string; explanation: string };
  } | null>(null);

  // Payment link popup
  const [generatedLink, setGeneratedLink] = useState<{
    reference: string;
    amount: string;
    token: string;
  } | null>(null);

  const activeBiz = businesses.find((b) => b.id === activeBusinessId) ?? null;

  const loadWorkspaceData = useCallback(
    async (bizId: string, h = horizon, s = scenario) => {
      try {
        const [recvRes, prioRes, fcRes, actRes, permRes] = await Promise.all([
          apiRequest<{ receivables: ReceivableRow[] }>(`/api/v1/businesses/${bizId}/receivables`),
          apiRequest<{ priorities: PriorityRow[] }>(`/api/v1/businesses/${bizId}/priority`),
          apiRequest<{ forecast: ForecastBriefing }>(
            `/api/v1/businesses/${bizId}/forecast?horizon=${h}&scenario=${s}`,
          ),
          apiRequest<{ events: AuditRow[] }>(`/api/v1/businesses/${bizId}/activity?limit=30`),
          apiRequest<{ permissions: PermissionRow[] }>(
            `/api/v1/businesses/${bizId}/wallet/permissions`,
          ),
        ]);
        setReceivables(recvRes.receivables);
        setPriorities(prioRes.priorities);
        setForecast(fcRes.forecast);
        setAuditEvents(actRes.events);
        setPermissions(permRes.permissions);

        try {
          const trRes = await apiRequest<{ treasury: TreasuryOverview }>(
            `/api/v1/businesses/${bizId}/treasury`,
          );
          setTreasury(trRes.treasury);
        } catch {
          setTreasury(null);
        }
      } catch (err) {
        setNotice({
          kind: 'err',
          text: err instanceof Error ? err.message : 'Failed to load business workspace',
        });
      }
    },
    [horizon, scenario],
  );

  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) {
      router.replace('/connect');
      return;
    }

    apiRequest<{ businesses: BusinessRow[] }>('/api/v1/businesses')
      .then(async (res) => {
        if (res.businesses.length === 0) {
          router.replace('/connect?newBusiness=1');
          return;
        }
        setBusinesses(res.businesses);
        const firstId = res.businesses[0]!.id;
        setActiveBusinessId(firstId);
        await loadWorkspaceData(firstId);
      })
      .catch(() => {
        setStoredAuthToken(null);
        router.replace('/connect');
      })
      .finally(() => setBootLoading(false));
  }, [router, loadWorkspaceData]);

  async function handleSwitchBusiness(nextId: string) {
    setActiveBusinessId(nextId);
    setChatLog([]);
    await apiRequest(`/api/v1/businesses/${nextId}/switch`, { method: 'POST' }).catch(() => {});
    await loadWorkspaceData(nextId);
  }

  async function handleTogglePause() {
    if (!activeBiz) return;
    const endpoint = activeBiz.agent_paused ? 'resume' : 'pause';
    try {
      await apiRequest(`/api/v1/businesses/${activeBiz.id}/agent/${endpoint}`, {
        method: 'POST',
        body: { reason: `Owner toggled ${endpoint} from dashboard` },
      });
      setBusinesses((prev) =>
        prev.map((b) => (b.id === activeBiz.id ? { ...b, agent_paused: !b.agent_paused } : b)),
      );
      setNotice({
        kind: 'ok',
        text: activeBiz.agent_paused ? 'Agent resumed.' : 'Agent paused immediately.',
      });
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Pause toggle failed' });
    }
  }

  async function handleSendAgentChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatInput.trim() || !activeBusinessId) return;
    const text = chatInput.trim();
    setChatInput('');
    setChatLog((prev) => [...prev, { role: 'owner', text }]);
    setChatBusy(true);
    try {
      const res = await apiRequest<{ reply: string }>(
        `/api/v1/businesses/${activeBusinessId}/agent/chat`,
        {
          method: 'POST',
          body: { message: text },
        },
      );
      setChatLog((prev) => [...prev, { role: 'veyra', text: res.reply }]);
      await loadWorkspaceData(activeBusinessId);
    } catch (err) {
      setChatLog((prev) => [
        ...prev,
        { role: 'veyra', text: `Error: ${err instanceof Error ? err.message : 'Request failed'}` },
      ]);
    } finally {
      setChatBusy(false);
    }
  }

  async function handleCreateReceivable(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz) return;
    setNotice(null);
    try {
      await apiRequest(`/api/v1/businesses/${activeBiz.id}/receivables`, {
        method: 'POST',
        body: {
          debtorName: newDebtor,
          amount: newAmount,
          denomination: activeBiz.operating_denomination,
          dueDate: newDueDate,
          contactChannel: 'whatsapp',
          contactValue: newContact,
          description: newDesc,
        },
      });
      setNewDebtor('');
      setNewAmount('');
      setNewContact('');
      setNewDesc('');
      setShowAddRecv(false);
      setNotice({ kind: 'ok', text: 'Receivable validated and saved.' });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Could not save' });
    }
  }

  async function handleGenerateLink(receivableId: string) {
    if (!activeBiz) return;
    try {
      const res = await apiRequest<{
        paymentRequest: { reference: string; token_amount_formatted: string; token_symbol: string };
      }>(`/api/v1/businesses/${activeBiz.id}/payment-requests`, {
        method: 'POST',
        body: { receivableId },
      });
      setGeneratedLink({
        reference: res.paymentRequest.reference,
        amount: res.paymentRequest.token_amount_formatted,
        token: res.paymentRequest.token_symbol,
      });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate payment request',
      });
    }
  }

  async function handleSendWhatsAppReminder(receivableId: string) {
    if (!activeBiz) return;
    try {
      const res = await apiRequest<{ providerMessageId: string }>(
        `/api/v1/businesses/${activeBiz.id}/receivables/${receivableId}/collection-actions`,
        { method: 'POST', body: {} },
      );
      setNotice({
        kind: 'ok',
        text: `WhatsApp payment request sent live (${res.providerMessageId}).`,
      });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Collection message blocked or failed',
      });
    }
  }

  async function handleCsvPreview() {
    if (!activeBiz || !csvText.trim()) return;
    try {
      const res = await apiRequest<{
        validCount: number;
        invalidCount: number;
        duplicateCount: number;
        validRows: Array<{ rowNumber: number; normalized: Record<string, unknown> }>;
      }>(`/api/v1/businesses/${activeBiz.id}/receivables/import/preview`, {
        method: 'POST',
        body: { csv: csvText },
      });
      setCsvPreview(res);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'CSV preview failed' });
    }
  }

  async function handleCsvCommit() {
    if (!activeBiz || !csvPreview || csvPreview.validRows.length === 0) return;
    try {
      const res = await apiRequest<{ createdCount: number }>(
        `/api/v1/businesses/${activeBiz.id}/receivables/import/commit`,
        {
          method: 'POST',
          body: { rows: csvPreview.validRows.map((r) => r.normalized) },
        },
      );
      setCsvPreview(null);
      setCsvText('');
      setNotice({ kind: 'ok', text: `Imported ${res.createdCount} validated receivable(s).` });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'CSV commit failed' });
    }
  }

  async function handlePreviewFx(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz) return;
    try {
      const dest = fxSource === 'USDT' ? 'cNGN' : 'USDT';
      const res = await apiRequest<{
        estimatedOutputFormatted: string;
        feeBps: number;
        policyDecision: { decision: string; explanation: string };
      }>(`/api/v1/businesses/${activeBiz.id}/treasury/conversions/quote`, {
        method: 'POST',
        body: {
          sourceAsset: fxSource,
          destinationAsset: dest,
          sourceAmountDecimal: fxAmount,
          firm: false,
        },
      });
      setFxResult(res);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'FX preview failed' });
    }
  }

  async function handleRevokePermission(permissionId: string) {
    if (!activeBiz) return;
    try {
      await apiRequest(
        `/api/v1/businesses/${activeBiz.id}/wallet/permissions/${permissionId}/revoke`,
        { method: 'POST', body: { reason: 'Owner revoked from dashboard' } },
      );
      setNotice({ kind: 'ok', text: 'Session permission revoked.' });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Revoke failed' });
    }
  }

  if (bootLoading || !activeBiz) {
    return (
      <div className="min-h-screen bg-[#F5F4EE] flex items-center justify-center">
        <div className="text-center space-y-4">
          <VeyraMascot reaction="curious" size={88} className="mx-auto" />
          <div className="font-mono-tabular text-[13px] text-[#5C615B]">
            Loading live business workspace...
          </div>
        </div>
      </div>
    );
  }

  const denomSymbol = activeBiz.operating_denomination === 'NGN' ? '₦' : '$';

  return (
    <div className="min-h-screen bg-[#F5F4EE] text-[#0A0B0A]">
      {/* Exact same sticky morphing navigation system — NO desktop sidebar */}
      <Navbar
        mode="dashboard"
        dashboard={{
          businesses,
          activeBusinessId,
          onSelectBusiness: handleSwitchBusiness,
          activeTab,
          onSelectTab: setActiveTab,
          agentPaused: activeBiz.agent_paused,
          onTogglePause: handleTogglePause,
          onLogout: () => {
            setStoredAuthToken(null);
            router.push('/');
          },
        }}
      />

      <main className="pt-28 pb-20 px-6 md:px-10 max-w-[1380px] mx-auto space-y-8">
        {/* Contextual Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#0A0B0A]/10">
          <div>
            <div className="flex items-center gap-2.5 font-mono-tabular text-[11.5px] uppercase tracking-[0.12em] text-[#5C615B]">
              <span>{activeBiz.name}</span>
              <span>·</span>
              <span>{activeBiz.operating_denomination}</span>
              <span>·</span>
              <span className={activeBiz.agent_paused ? 'text-[#B42318]' : 'text-[#146C43]'}>
                {activeBiz.agent_paused ? 'Agent Paused' : 'Bounded Autonomy Active'}
              </span>
            </div>
            <h1 className="mt-2 text-[32px] sm:text-[40px] font-semibold tracking-[-0.035em] leading-none capitalize">
              {activeTab === 'outlook' ? 'Financial Outlook' : activeTab}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadWorkspaceData(activeBiz.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium bg-white border border-[#0A0B0A]/14 hover:border-[#0A0B0A] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh live data
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('receivables');
                setShowAddRecv(true);
              }}
              className="veyra-connect-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium bg-[#0A0B0A] text-[#F5F4EE]"
            >
              <Plus className="w-4 h-4 text-[#D7FF32]" />
              Add receivable
            </button>
          </div>
        </div>

        {/* Status banner */}
        {notice && (
          <div
            className={`px-4 py-3 border flex items-center justify-between text-[13.5px] ${
              notice.kind === 'ok'
                ? 'border-[#146C43]/30 bg-[#146C43]/[0.06] text-[#146C43]'
                : 'border-[#B42318]/30 bg-[#B42318]/[0.06] text-[#B42318]'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[12px] underline ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Fixed Payment Link Drawer Notice */}
        {generatedLink && (
          <div className="bg-[#0A0B0A] text-[#F5F4EE] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                Fixed-Amount Celo Checkout Created
              </div>
              <div className="mt-1 text-[14.5px]">
                Reference <strong className="font-mono-tabular">{generatedLink.reference}</strong> ·{' '}
                <span className="font-mono-tabular">
                  {generatedLink.amount} {generatedLink.token}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <Link
                href={`/pay/${generatedLink.reference}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 bg-[#D7FF32] text-[#0A0B0A] px-4 py-2 text-[13px] font-semibold"
              >
                Open Checkout <ArrowUpRight className="w-4 h-4" />
              </Link>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `${window.location.origin}/pay/${generatedLink.reference}`,
                  );
                  setNotice({ kind: 'ok', text: 'Checkout URL copied to clipboard.' });
                }}
                className="inline-flex items-center gap-1.5 border border-[#F5F4EE]/22 px-3 py-2 text-[13px]"
              >
                <Copy className="w-3.5 h-3.5" /> Copy link
              </button>
            </div>
          </div>
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* Primary Financial Position Strip — strictly separated by certainty */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="rounded-[22px] bg-white border border-[#0A0B0A]/12 p-6 shadow-[0_18px_40px_-28px_rgba(10,11,10,0.16)]">
                <div className="text-[12px] text-[#5C615B]">
                  Verified Available Treasury
                </div>
                <div className="mt-2.5 font-mono-tabular text-[28px] font-semibold tracking-[-0.03em]">
                  {denomSymbol}
                  {forecast?.verifiedTreasuryBalances.operatingAssetVerified ?? '0.00'}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[12px] text-[#146C43] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified on Celo · {treasury ? `${treasury.verifiedOnChainBalances.USDT.formatted} USD₮` : 'No wallet'}
                </div>
              </div>

              <div className="rounded-[22px] bg-white border border-[#0A0B0A]/12 p-6 shadow-[0_18px_40px_-28px_rgba(10,11,10,0.12)]">
                <div className="text-[12px] text-[#5C615B]">
                  Unpaid Receivables
                </div>
                <div className="mt-2.5 font-mono-tabular text-[28px] font-semibold tracking-[-0.03em]">
                  {denomSymbol}
                  {forecast?.receivablesSummary.totalUnpaidOutstanding ?? '0.00'}
                </div>
                <div className="mt-2 text-[12px] text-[#5C615B]">
                  Overdue: {denomSymbol}
                  {forecast?.receivablesSummary.overdueUnpaid ?? '0.00'}
                </div>
              </div>

              <div className="rounded-[22px] bg-white border border-[#0A0B0A]/12 p-6 shadow-[0_18px_40px_-28px_rgba(10,11,10,0.12)]">
                <div className="text-[12px] text-[#5C615B]">
                  Promised Inflows (Separate)
                </div>
                <div className="mt-2.5 font-mono-tabular text-[28px] font-semibold tracking-[-0.03em] text-[#9A6700]">
                  {denomSymbol}
                  {forecast?.receivablesSummary.promisedInflowsSeparate ?? '0.00'}
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[12px] text-[#9A6700]">
                  <Clock className="w-3.5 h-3.5" />
                  Commitments — not verified cash
                </div>
              </div>

              <div className="rounded-[22px] bg-white border border-[#0A0B0A]/12 p-6 shadow-[0_18px_40px_-28px_rgba(10,11,10,0.12)]">
                <div className="text-[12px] text-[#5C615B]">
                  Recorded Obligations (30d)
                </div>
                <div className="mt-2.5 font-mono-tabular text-[28px] font-semibold tracking-[-0.03em]">
                  {denomSymbol}
                  {forecast?.recordedObligationsInHorizon ?? '0.00'}
                </div>
                <div className="mt-2 text-[12px] text-[#5C615B]">
                  Expected net: {denomSymbol}
                  {forecast?.forecastEstimate.estimatedNetPosition ?? '0.00'}
                </div>
              </div>
            </div>

            {/* Priority Queue + Live Groq Owner Agent */}
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Left 6 cols: Collection Priority Queue */}
              <div className="lg:col-span-6 rounded-[24px] bg-white border border-[#0A0B0A]/12 p-6 shadow-[0_22px_50px_-30px_rgba(10,11,10,0.15)]">
                <div className="flex items-center justify-between pb-4 border-b border-[#0A0B0A]/10">
                  <div>
                    <h2 className="text-[16px] font-semibold">Collection Priorities</h2>
                    <p className="text-[12.5px] text-[#5C615B]">
                      Explainable priority ranking · never blindly chases oldest debt
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('receivables')}
                    className="text-[12.5px] font-medium text-[#0A0B0A] hover:underline"
                  >
                    View all →
                  </button>
                </div>

                {priorities.length === 0 ? (
                  <div className="py-10 text-center space-y-3">
                    <VeyraMascot reaction="idle" size={76} className="mx-auto" />
                    <div className="text-[14px] font-medium">No outstanding receivables yet</div>
                    <p className="text-[13px] text-[#5C615B] max-w-xs mx-auto">
                      Tell Veyra in the chat panel or click “Add receivable” to record your first
                      obligation.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#0A0B0A]/8 mt-2">
                    {priorities.slice(0, 6).map((p) => (
                      <div key={p.receivableId} className="py-4 flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="font-medium text-[14.5px]">{p.debtorName}</div>
                          <div className="text-[12.5px] text-[#5C615B] mt-0.5">
                            {p.explainableFactors[0]}
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleGenerateLink(p.receivableId)}
                              className="text-[12px] font-medium px-2.5 py-1 border border-[#0A0B0A]/18 hover:bg-[#0A0B0A] hover:text-[#F5F4EE] transition-colors"
                            >
                              Payment link
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendWhatsAppReminder(p.receivableId)}
                              className="text-[12px] font-medium px-2.5 py-1 border border-[#0A0B0A]/18 hover:bg-[#D7FF32] transition-colors"
                            >
                              WhatsApp reminder
                            </button>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-tabular font-semibold text-[15px]">
                            {p.denomination} {p.outstandingFormatted}
                          </div>
                          <div className="font-mono-tabular text-[11px] uppercase text-[#5C615B] mt-0.5">
                            Score {p.priorityScore} · {p.priorityTier}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right 6 cols: Live Veyra Conversational Agent (Groq) */}
              <div className="lg:col-span-6 rounded-[24px] bg-[#111311] text-[#F5F4EE] border border-[#F5F4EE]/12 p-6 flex flex-col min-h-[430px] shadow-[0_26px_55px_-28px_rgba(0,0,0,0.45)]">
                <div className="flex items-center justify-between pb-4 border-b border-[#F5F4EE]/12">
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="w-4 h-4 text-[#D7FF32]" />
                    <span className="text-[14.5px] font-semibold">Veyra Operator Chat</span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[#D7FF32]">
                    Active
                  </span>
                </div>

                <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-[300px]">
                  {chatLog.length === 0 ? (
                    <div className="text-[13.5px] text-[#F5F4EE]/65 space-y-2 py-4">
                      <p>Ask Veyra anything scoped strictly to {activeBiz.name}:</p>
                      <div className="space-y-1.5 text-[12.5px] font-mono-tabular text-[#D7FF32]/90">
                        <div>• “What is our live treasury balance?”</div>
                        <div>• “Preview converting 5 USDT to cNGN”</div>
                        <div>• “Who owes us money right now?”</div>
                      </div>
                    </div>
                  ) : (
                    chatLog.map((m, i) => (
                      <div
                        key={i}
                        className={`p-3.5 text-[13.5px] leading-relaxed whitespace-pre-wrap ${
                          m.role === 'owner'
                            ? 'bg-[#181A18] border border-[#F5F4EE]/12 ml-8'
                            : 'bg-[#D7FF32] text-[#0A0B0A] font-medium mr-8'
                        }`}
                      >
                        {m.text}
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendAgentChat} className="pt-3 border-t border-[#F5F4EE]/12 flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Instruct Veyra in plain language..."
                    className="flex-1 bg-[#151715] border border-[#F5F4EE]/18 focus:border-[#D7FF32] focus:outline-none px-3.5 py-2.5 text-[13.5px] text-[#F5F4EE]"
                  />
                  <button
                    type="submit"
                    disabled={chatBusy}
                    className="bg-[#D7FF32] text-[#0A0B0A] px-4 py-2.5 text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {chatBusy ? '...' : 'Send'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* ==================== RECEIVABLES TAB ==================== */}
        {activeTab === 'receivables' && (
          <div className="space-y-6">
            {showAddRecv && (
              <form
                onSubmit={handleCreateReceivable}
                className="bg-white border border-[#0A0B0A]/14 p-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
              >
                <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-between pb-2 border-b border-[#0A0B0A]/10">
                  <span className="font-semibold text-[15px]">
                    New Receivable ({activeBiz.operating_denomination})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddRecv(false)}
                    className="text-[12.5px] text-[#5C615B]"
                  >
                    Close
                  </button>
                </div>
                <input
                  required
                  value={newDebtor}
                  onChange={(e) => setNewDebtor(e.target.value)}
                  placeholder="Debtor name *"
                  className="border border-[#0A0B0A]/18 px-3.5 py-2.5 text-[13.5px]"
                />
                <input
                  required
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  placeholder={`Amount in ${activeBiz.operating_denomination} *`}
                  className="border border-[#0A0B0A]/18 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                />
                <input
                  required
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="border border-[#0A0B0A]/18 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                />
                <input
                  required
                  value={newContact}
                  onChange={(e) => setNewContact(e.target.value)}
                  placeholder="WhatsApp number (+234...) *"
                  className="border border-[#0A0B0A]/18 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                />
                <input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Description / invoice reason"
                  className="border border-[#0A0B0A]/18 px-3.5 py-2.5 text-[13.5px]"
                />
                <button
                  type="submit"
                  className="bg-[#0A0B0A] text-[#D7FF32] font-medium px-4 py-2.5 text-[13.5px]"
                >
                  Validate & Save Receivable
                </button>
              </form>
            )}

            <div className="bg-white border border-[#0A0B0A]/12 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#0A0B0A]/10 bg-[#F5F4EE]/60 font-mono-tabular text-[11px] uppercase tracking-[0.08em] text-[#5C615B]">
                    <th className="py-3.5 px-4">Debtor</th>
                    <th className="py-3.5 px-4">Original</th>
                    <th className="py-3.5 px-4">Outstanding</th>
                    <th className="py-3.5 px-4">Due Date</th>
                    <th className="py-3.5 px-4">Asset</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0A0B0A]/8">
                  {receivables.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#5C615B]">
                        No receivables recorded yet.
                      </td>
                    </tr>
                  ) : (
                    receivables.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F5F4EE]/40">
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#0A0B0A]">{r.debtor_name}</div>
                          {r.description && (
                            <div className="text-[12px] text-[#5C615B]">{r.description}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-[#5C615B]">
                          {formatMinor(r.original_amount_minor, r.denomination)}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular font-semibold">
                          {formatMinor(r.outstanding_amount_minor, r.denomination)}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-[#5C615B]">
                          {String(r.due_date).slice(0, 10)}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular">
                          {r.preferred_settlement_asset}
                        </td>
                        <td className="py-3.5 px-4 capitalize text-[12.5px]">{r.status}</td>
                        <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleGenerateLink(r.id)}
                            className="text-[12px] font-medium px-2.5 py-1 border border-[#0A0B0A]/18 hover:bg-[#0A0B0A] hover:text-[#F5F4EE]"
                          >
                            Checkout link
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppReminder(r.id)}
                            className="text-[12px] font-medium px-2.5 py-1 border border-[#0A0B0A]/18 hover:bg-[#D7FF32]"
                          >
                            WhatsApp
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Bulk CSV Preview & Validation */}
            <div className="bg-white border border-[#0A0B0A]/12 p-6 space-y-4">
              <div className="flex items-center gap-2 font-semibold text-[15px]">
                <FileSpreadsheet className="w-4 h-4" />
                Bulk CSV Import (Preview & Duplicate Check)
              </div>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="debtor_name,amount,denomination,due_date,contact_channel,contact_value,description&#10;Acme Ltd,150000,NGN,2026-12-20,whatsapp,+2348090001111,December supply"
                className="w-full border border-[#0A0B0A]/16 p-3 font-mono-tabular text-[12.5px] bg-[#F5F4EE]/35"
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCsvPreview}
                  className="px-4 py-2 text-[13px] font-medium bg-[#0A0B0A] text-[#F5F4EE]"
                >
                  Preview & Validate CSV
                </button>
                {csvPreview && (
                  <>
                    <span className="font-mono-tabular text-[12.5px] text-[#5C615B]">
                      Valid: {csvPreview.validCount} · Invalid: {csvPreview.invalidCount} ·
                      Duplicates: {csvPreview.duplicateCount}
                    </span>
                    {csvPreview.validCount > 0 && (
                      <button
                        type="button"
                        onClick={handleCsvCommit}
                        className="px-4 py-2 text-[13px] font-semibold bg-[#D7FF32] text-[#0A0B0A]"
                      >
                        Commit {csvPreview.validCount} Valid Row(s)
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TREASURY TAB ==================== */}
        {activeTab === 'treasury' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-[#0A0B0A]/14 p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-[16px]">
                    <Wallet className="w-4 h-4" />
                    Dedicated Altana Smart Wallet (Celo 42220)
                  </div>
                  {treasury && (
                    <a
                      href={treasury.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono-tabular text-[12px] text-[#0A0B0A] hover:underline"
                    >
                      CeloScan <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                {treasury ? (
                  <>
                    <div className="font-mono-tabular text-[13px] bg-[#F5F4EE] border border-[#0A0B0A]/10 p-3 break-all">
                      {treasury.walletAddress}
                    </div>
                    <div className="grid sm:grid-cols-3 gap-4">
                      {(['cNGN', 'USDT', 'CELO'] as const).map((sym) => (
                        <div key={sym} className="border border-[#0A0B0A]/10 p-4">
                          <div className="font-mono-tabular text-[11px] text-[#5C615B]">
                            Verified {sym}
                          </div>
                          <div className="mt-1 font-mono-tabular text-[22px] font-semibold">
                            {treasury.verifiedOnChainBalances[sym].formatted}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="text-[12px] font-mono-tabular text-[#5C615B] pt-2 border-t border-[#0A0B0A]/10">
                      Internal Ledger Reconciliation — cNGN:{' '}
                      {treasury.internalLedgerBalances.cNGN.formatted} · USD₮:{' '}
                      {treasury.internalLedgerBalances.USDT.formatted}
                    </div>
                  </>
                ) : (
                  <p className="text-[14px] text-[#5C615B]">
                    No Altana wallet provisioned for this workspace yet.
                  </p>
                )}
              </div>

              {/* Scoped Altana Permissions */}
              <div className="bg-white border border-[#0A0B0A]/12 p-6 space-y-4">
                <div className="flex items-center gap-2 font-semibold text-[15px]">
                  <KeyRound className="w-4 h-4" />
                  Scoped Altana Agent Permissions
                </div>
                {permissions.length === 0 ? (
                  <p className="text-[13.5px] text-[#5C615B]">
                    No active spending or treasury session keys granted yet (fail-closed default).
                  </p>
                ) : (
                  <div className="divide-y divide-[#0A0B0A]/8">
                    {permissions.map((perm) => (
                      <div key={perm.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <div className="font-mono-tabular text-[13px] font-semibold">
                            {perm.permission_type} · {perm.status}
                          </div>
                          <div className="font-mono-tabular text-[11.5px] text-[#5C615B]">
                            Expires: {new Date(perm.expires_at).toLocaleString()}
                          </div>
                        </div>
                        {perm.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => handleRevokePermission(perm.id)}
                            className="px-3 py-1.5 text-[12px] font-medium border border-[#B42318] text-[#B42318] hover:bg-[#B42318] hover:text-white transition-colors"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Live Textile FX v2 Quote Preview */}
            <div className="lg:col-span-5 bg-[#0A0B0A] text-[#F5F4EE] p-6 space-y-5">
              <div className="font-mono-tabular text-[11px] uppercase tracking-[0.12em] text-[#D7FF32]">
                Textile FX v2 · Live Celo RFQ Preview
              </div>
              <form onSubmit={handlePreviewFx} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={fxSource}
                    onChange={(e) => setFxSource(e.target.value as 'USDT' | 'cNGN')}
                    className="bg-[#151715] border border-[#F5F4EE]/18 px-3 py-2.5 text-[13.5px]"
                  >
                    <option value="USDT">USD₮ → cNGN</option>
                    <option value="cNGN">cNGN → USD₮</option>
                  </select>
                  <input
                    value={fxAmount}
                    onChange={(e) => setFxAmount(e.target.value)}
                    className="bg-[#151715] border border-[#F5F4EE]/18 px-3 py-2.5 font-mono-tabular text-[14px]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-[#D7FF32] text-[#0A0B0A] py-2.5 text-[13.5px] font-semibold"
                >
                  Fetch Live Indicative Quote
                </button>
              </form>

              {fxResult && (
                <div className="border-t border-[#F5F4EE]/12 pt-4 space-y-2 text-[13.5px]">
                  <div className="font-mono-tabular text-[22px] font-semibold text-[#D7FF32]">
                    {fxResult.estimatedOutputFormatted} {fxSource === 'USDT' ? 'cNGN' : 'USD₮'}
                  </div>
                  <div className="font-mono-tabular text-[12px] text-[#F5F4EE]/65">
                    Fee: {fxResult.feeBps} bps · Policy: {fxResult.policyDecision.decision}
                  </div>
                  <p className="text-[12.5px] text-[#F5F4EE]/75">
                    {fxResult.policyDecision.explanation}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== OUTLOOK TAB ==================== */}
        {activeTab === 'outlook' && forecast && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              {(['today', '7d', '30d', '90d'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setHorizon(h);
                    loadWorkspaceData(activeBiz.id, h, scenario);
                  }}
                  className={`px-3.5 py-1.5 text-[13px] font-mono-tabular border ${
                    horizon === h
                      ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#0A0B0A]'
                      : 'bg-white border-[#0A0B0A]/14 text-[#5C615B]'
                  }`}
                >
                  {h}
                </button>
              ))}
              <span className="mx-2 text-[#7B807A]">|</span>
              {(['conservative', 'expected', 'optimistic'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setScenario(s);
                    loadWorkspaceData(activeBiz.id, horizon, s);
                  }}
                  className={`px-3.5 py-1.5 text-[13px] capitalize border ${
                    scenario === s
                      ? 'bg-[#D7FF32] text-[#0A0B0A] border-[#0A0B0A]/25 font-semibold'
                      : 'bg-white border-[#0A0B0A]/14 text-[#5C615B]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-3 gap-5">
              <div className="bg-white border border-[#0A0B0A]/12 p-6">
                <div className="font-mono-tabular text-[11px] uppercase text-[#5C615B]">
                  Verified Opening Balance
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold">
                  {denomSymbol}
                  {forecast.verifiedTreasuryBalances.operatingAssetVerified}
                </div>
              </div>
              <div className="bg-white border border-[#0A0B0A]/12 p-6">
                <div className="font-mono-tabular text-[11px] uppercase text-[#5C615B]">
                  Estimated Inflows ({scenario})
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold">
                  {denomSymbol}
                  {forecast.forecastEstimate.estimatedInflows}
                </div>
              </div>
              <div className="bg-[#0A0B0A] text-[#F5F4EE] p-6">
                <div className="font-mono-tabular text-[11px] uppercase text-[#D7FF32]">
                  Projected Net Position ({horizon})
                </div>
                <div className="mt-2 font-mono-tabular text-[26px] font-semibold text-[#D7FF32]">
                  {denomSymbol}
                  {forecast.forecastEstimate.estimatedNetPosition}
                </div>
              </div>
            </div>

            <div className="border border-[#9A6700]/30 bg-[#9A6700]/[0.06] p-4 flex items-start gap-3 text-[13.5px]">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <div>
                <strong>{forecast.confidenceLabel}:</strong> {forecast.caveat}
              </div>
            </div>
          </div>
        )}

        {/* ==================== ACTIVITY TAB ==================== */}
        {activeTab === 'activity' && (
          <div className="bg-white border border-[#0A0B0A]/12 divide-y divide-[#0A0B0A]/8">
            {auditEvents.length === 0 ? (
              <div className="p-10 text-center text-[#5C615B]">No audit events yet.</div>
            ) : (
              auditEvents.map((ev) => (
                <div key={ev.id} className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[12px] font-semibold text-[#0A0B0A]">
                        {ev.event_type}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#7B807A]">
                        by {ev.actor_type}
                      </span>
                    </div>
                    <div className="text-[13.5px] text-[#5C615B] mt-0.5">{ev.reason}</div>
                  </div>
                  <div className="font-mono-tabular text-[11.5px] text-[#7B807A] shrink-0">
                    {new Date(ev.created_at).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ==================== SETTINGS TAB ==================== */}
        {activeTab === 'settings' && (
          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-white border border-[#0A0B0A]/12 p-6 space-y-4">
              <div className="flex items-center gap-2 font-semibold text-[16px]">
                <ShieldCheck className="w-4 h-4 text-[#146C43]" />
                On-Chain Agent Identity (ERC-8004)
              </div>
              <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                Veyra is registered on Celo Mainnet’s canonical ERC-8004 AgentIdentity registry.
                Identity verifies agent provenance and never grants spending authority.
              </p>
              <div className="font-mono-tabular text-[12.5px] bg-[#F5F4EE] p-3 border border-[#0A0B0A]/10">
                Agent ID: #10237 · Registry: 0x8004A169...9a432
              </div>
              <a
                href="https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline"
              >
                View CeloScan registration proof <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="bg-white border border-[#0A0B0A]/12 p-6 space-y-4">
              <div className="font-semibold text-[16px]">Operational Safety Controls</div>
              <p className="text-[13.5px] text-[#5C615B]">
                Pausing stops all automated debtor reminders and treasury executions for{' '}
                <strong>{activeBiz.name}</strong> without affecting any other business you manage.
              </p>
              <button
                type="button"
                onClick={handleTogglePause}
                className="px-5 py-2.5 text-[13.5px] font-semibold bg-[#0A0B0A] text-[#D7FF32]"
              >
                {activeBiz.agent_paused ? 'Resume Agent Operations' : 'Pause Agent Operations'}
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
