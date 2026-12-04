'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraMascot } from '@/components/VeyraMascot';
import { ReceiptCard, ReceiptQrGraphic } from '@/components/ReceiptCard';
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

function formatAmount(raw: string | undefined | null, decimals = 2): string {
  if (!raw) return '0.00';
  const cleaned = String(raw).replace(/,/g, '').trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return cleaned;
  return num.toLocaleString(undefined, {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  });
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';

  const [bootLoading, setBootLoading] = useState(true);
  const [businesses, setBusinesses] = useState<BusinessRow[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [fabHover, setFabHover] = useState(false);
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

  // FX Preview & Convert state
  const [fxSource, setFxSource] = useState<'USDT' | 'cNGN'>('USDT');
  const [fxAmount, setFxAmount] = useState('5');
  const [fxBusy, setFxBusy] = useState(false);
  const [fxResult, setFxResult] = useState<{
    estimatedOutputFormatted: string;
    feeBps: number;
    policyDecision: { decision: string; explanation: string };
  } | null>(null);

  // Payment link drawer
  const [generatedLink, setGeneratedLink] = useState<{
    reference: string;
    amount: string;
    token: string;
  } | null>(null);

  const activeBiz = businesses.find((b) => b.id === activeBusinessId) ?? null;

  const loadWorkspaceData = useCallback(
    async (bizId: string, h = horizon, s = scenario) => {
      try {
        const [recvRes, prioRes, fcRes, actRes, permRes, trSettled] = await Promise.all([
          apiRequest<{ receivables: ReceivableRow[] }>(`/api/v1/businesses/${bizId}/receivables`),
          apiRequest<{ priorities: PriorityRow[] }>(`/api/v1/businesses/${bizId}/priority`),
          apiRequest<{ forecast: ForecastBriefing }>(
            `/api/v1/businesses/${bizId}/forecast?horizon=${h}&scenario=${s}`,
          ),
          apiRequest<{ events: AuditRow[] }>(`/api/v1/businesses/${bizId}/activity?limit=30`),
          apiRequest<{ permissions: PermissionRow[] }>(
            `/api/v1/businesses/${bizId}/wallet/permissions`,
          ),
          apiRequest<{ treasury: TreasuryOverview }>(`/api/v1/businesses/${bizId}/treasury`)
            .then((r) => r.treasury)
            .catch(() => null),
        ]);
        setReceivables(recvRes.receivables);
        setPriorities(prioRes.priorities);
        setForecast(fcRes.forecast);
        setAuditEvents(actRes.events);
        setPermissions(permRes.permissions);
        if (trSettled) {
          setTreasury(trSettled);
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
        text: err instanceof Error ? err.message : 'Failed to generate payment link',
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
        text: `WhatsApp payment request delivered (${res.providerMessageId}).`,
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
      setFxBusy(true);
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
    } finally {
      setFxBusy(false);
    }
  }

  async function handleExecuteFx() {
    if (!activeBiz) return;
    const dest = fxSource === 'USDT' ? 'cNGN' : 'USDT';
    try {
      setFxBusy(true);
      const quote = await apiRequest<{ conversion?: { id: string } }>(
        `/api/v1/businesses/${activeBiz.id}/treasury/conversions/quote`,
        {
          method: 'POST',
          body: {
            sourceAsset: fxSource,
            destinationAsset: dest,
            sourceAmountDecimal: fxAmount,
            firm: true,
          },
        },
      );
      if (!quote.conversion?.id) {
        throw new Error('Could not lock a firm quote right now.');
      }
      const exec = await apiRequest<{ status?: string; explorerUrl?: string }>(
        `/api/v1/businesses/${activeBiz.id}/treasury/conversions/execute`,
        {
          method: 'POST',
          body: { conversionId: quote.conversion.id },
        },
      );
      setNotice({
        kind: 'ok',
        text: `Converted ${fxAmount} ${fxSource} to ${dest} (${exec.status ?? 'completed'}).`,
      });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Conversion could not execute',
      });
    } finally {
      setFxBusy(false);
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
          <div className="text-[13.5px] text-[#5C615B]">Loading your business workspace...</div>
        </div>
      </div>
    );
  }

  const denomSymbol = activeBiz.operating_denomination === 'NGN' ? '₦' : '$';
  const defaultAsset = activeBiz.operating_denomination === 'NGN' ? 'cNGN' : 'USD₮';

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F5F4EE] text-[#0A0B0A]">
      {/* Exact same sticky morphing navigation — NO desktop sidebar */}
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

      <main className="pt-28 pb-20 px-4 sm:px-6 md:px-10 max-w-[1380px] w-full mx-auto space-y-8 min-w-0">
        {/* Contextual Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#0A0B0A]/10">
          <div>
            <div className="flex items-center gap-2.5 text-[12.5px] text-[#5C615B]">
              <span className="font-medium text-[#0A0B0A]">{activeBiz.name}</span>
              <span>·</span>
              <span className="font-mono-tabular">{activeBiz.operating_denomination}</span>
              <span>·</span>
              <span
                className={
                  activeBiz.agent_paused
                    ? 'text-[#B42318] font-medium'
                    : 'text-[#146C43] font-medium'
                }
              >
                {activeBiz.agent_paused ? 'Agent Paused' : 'Active within policy'}
              </span>
            </div>
            <h1 className="mt-2 text-[34px] sm:text-[42px] font-semibold tracking-[-0.038em] leading-none capitalize">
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
              Refresh
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('receivables');
                setShowAddRecv(true);
              }}
              className="veyra-connect-btn inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[13px] font-medium bg-[#0A0B0A] text-[#F5F4EE]"
            >
              <Plus className="w-4 h-4 text-[#D7FF32]" />
              Add receivable
            </button>
          </div>
        </div>

        {/* Status banner */}
        {notice && (
          <div
            className={`rounded-2xl px-5 py-3.5 border flex items-center justify-between text-[13.5px] ${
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

        {/* Fixed Payment Link Perforated Receipt Notice */}
        {generatedLink && (
          <ReceiptCard
            variant="dark"
            top={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[12.5px] font-medium text-[#D7FF32]">
                    Pay Link Ready · Fixed Amount
                  </div>
                  <div className="mt-1 font-mono-tabular text-[22px] font-semibold">
                    {generatedLink.amount} {generatedLink.token}
                  </div>
                  <div className="text-[13px] text-[#F5F4EE]/65 mt-0.5">
                    Reference {generatedLink.reference} · Settles straight to your business wallet
                  </div>
                </div>
                <ReceiptQrGraphic seed={generatedLink.reference} size={62} />
              </div>
            }
            bottom={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[12.5px] text-[#F5F4EE]/65">
                  Share directly with debtor — no app install needed
                </span>
                <div className="flex items-center gap-2.5">
                  <Link
                    href={`/pay/${generatedLink.reference}`}
                    target="_blank"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#D7FF32] text-[#0A0B0A] px-4 py-2 text-[13px] font-semibold"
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
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F4EE]/22 px-4 py-2 text-[13px]"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy link
                  </button>
                </div>
              </div>
            }
          />
        )}

        {/* ==================== OVERVIEW TAB ==================== */}
        {activeTab === 'overview' && (
          <div className="space-y-8">
            {/* 4 Perforated Financial Position Receipts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <ReceiptCard
                className="veyra-surface-hover"
                top={
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#5C615B] truncate">Verified Treasury</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11px] font-medium shrink-0">
                        {defaultAsset}
                      </span>
                    </div>
                    <div className="mt-3 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold tracking-[-0.03em] break-words">
                      {denomSymbol}
                      {formatAmount(forecast?.verifiedTreasuryBalances.operatingAssetVerified, 2)}
                    </div>
                  </div>
                }
                bottom={
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-[#146C43] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      Verified on Celo
                    </span>
                    <span className="font-mono-tabular text-[#5C615B]">
                      {treasury
                        ? `${formatAmount(treasury.verifiedOnChainBalances.CELO.formatted, 3)} CELO`
                        : '—'}
                    </span>
                  </div>
                }
              />

              <ReceiptCard
                className="veyra-surface-hover"
                top={
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#5C615B] truncate">Unpaid Receivables</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11px] font-medium shrink-0">
                        Open
                      </span>
                    </div>
                    <div className="mt-3 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold tracking-[-0.03em] break-words">
                      {denomSymbol}
                      {formatAmount(forecast?.receivablesSummary.totalUnpaidOutstanding, 2)}
                    </div>
                  </div>
                }
                bottom={
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[12px] text-[#5C615B]">
                    <span>Overdue</span>
                    <span className="font-mono-tabular font-medium text-[#0A0B0A]">
                      {denomSymbol}
                      {formatAmount(forecast?.receivablesSummary.overdueUnpaid, 2)}
                    </span>
                  </div>
                }
              />

              <ReceiptCard
                className="veyra-surface-hover"
                top={
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#5C615B] truncate">Promised Inflows</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#9A6700]/10 text-[#9A6700] text-[11px] font-medium shrink-0">
                        Not Cash
                      </span>
                    </div>
                    <div className="mt-3 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold tracking-[-0.03em] text-[#9A6700] break-words">
                      {denomSymbol}
                      {formatAmount(forecast?.receivablesSummary.promisedInflowsSeparate, 2)}
                    </div>
                  </div>
                }
                bottom={
                  <div className="flex items-center gap-1.5 text-[12px] text-[#9A6700]">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>Tracked separately from treasury</span>
                  </div>
                }
              />

              <ReceiptCard
                className="veyra-surface-hover"
                top={
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#5C615B] truncate">Obligations (30d)</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11px] font-medium shrink-0">
                        30d
                      </span>
                    </div>
                    <div className="mt-3 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold tracking-[-0.03em] break-words">
                      {denomSymbol}
                      {formatAmount(forecast?.recordedObligationsInHorizon, 2)}
                    </div>
                  </div>
                }
                bottom={
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[12px] text-[#5C615B]">
                    <span>Expected net</span>
                    <span className="font-mono-tabular font-medium text-[#0A0B0A]">
                      {denomSymbol}
                      {formatAmount(forecast?.forecastEstimate.estimatedNetPosition, 2)}
                    </span>
                  </div>
                }
              />
            </div>

            {/* Full-Width Collection Priorities Receipt */}
            <ReceiptCard
              top={
                <div>
                  <div className="flex items-center justify-between gap-4 mb-4">
                    <div>
                      <h2 className="text-[18px] font-semibold tracking-[-0.02em]">
                        Collection Priorities
                      </h2>
                      <p className="text-[13px] text-[#5C615B]">
                        Explainable ranking · owner overridable
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11.5px] font-medium shrink-0">
                      {priorities.length} open
                    </span>
                  </div>

                  {priorities.length === 0 ? (
                    <div className="py-10 text-center space-y-3">
                      <VeyraMascot reaction="idle" size={84} className="mx-auto" />
                      <div className="text-[15px] font-medium">
                        No outstanding receivables yet
                      </div>
                      <p className="text-[13.5px] text-[#5C615B] max-w-sm mx-auto">
                        Tap the hummingbird chat button below or click “Add receivable” to record
                        your first invoice.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0A0B0A]/8">
                      {priorities.slice(0, 8).map((p) => (
                        <div
                          key={p.receivableId}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[15px]">{p.debtorName}</div>
                            <div className="text-[13px] text-[#5C615B] mt-0.5">
                              {p.explainableFactors[0]}
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleGenerateLink(p.receivableId)}
                                className="text-[12px] font-medium px-3.5 py-1 rounded-full border border-[#0A0B0A]/16 hover:bg-[#0A0B0A] hover:text-[#F5F4EE] transition-colors"
                              >
                                Pay link
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendWhatsAppReminder(p.receivableId)}
                                className="text-[12px] font-medium px-3.5 py-1 rounded-full border border-[#0A0B0A]/16 hover:bg-[#D7FF32] transition-colors"
                              >
                                WhatsApp
                              </button>
                            </div>
                          </div>
                          <div className="sm:text-right shrink-0">
                            <div className="font-mono-tabular font-semibold text-[16px]">
                              {p.denomination} {p.outstandingFormatted}
                            </div>
                            <div className="text-[12px] capitalize text-[#5C615B] mt-0.5">
                              {p.priorityTier} priority
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              }
              bottom={
                <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <span className="text-[#5C615B]">Updated live from workspace ledger</span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('receivables')}
                    className="font-medium text-[#0A0B0A] hover:underline"
                  >
                    Manage receivables →
                  </button>
                </div>
              }
            />
          </div>
        )}

        {/* ==================== RECEIVABLES TAB ==================== */}
        {activeTab === 'receivables' && (
          <div className="space-y-6">
            {showAddRecv && (
              <form onSubmit={handleCreateReceivable}>
                <ReceiptCard
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[16px]">
                          New Receivable ({activeBiz.operating_denomination})
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddRecv(false)}
                          className="text-[12.5px] text-[#5C615B] hover:text-[#0A0B0A]"
                        >
                          Close
                        </button>
                      </div>
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        <input
                          required
                          value={newDebtor}
                          onChange={(e) => setNewDebtor(e.target.value)}
                          placeholder="Debtor name *"
                          className="rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px]"
                        />
                        <input
                          required
                          value={newAmount}
                          onChange={(e) => setNewAmount(e.target.value)}
                          placeholder={`Amount in ${activeBiz.operating_denomination} *`}
                          className="rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                        />
                        <input
                          required
                          type="date"
                          value={newDueDate}
                          onChange={(e) => setNewDueDate(e.target.value)}
                          className="rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                        />
                        <input
                          required
                          value={newContact}
                          onChange={(e) => setNewContact(e.target.value)}
                          placeholder="WhatsApp number (+234...) *"
                          className="rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                        />
                        <input
                          value={newDesc}
                          onChange={(e) => setNewDesc(e.target.value)}
                          placeholder="Description / reason"
                          className="sm:col-span-2 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px]"
                        />
                      </div>
                    </div>
                  }
                  bottom={
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-[12.5px] text-[#5C615B]">
                        Settles in {defaultAsset} directly to your business wallet
                      </span>
                      <button
                        type="submit"
                        className="rounded-full bg-[#0A0B0A] text-[#D7FF32] font-medium px-6 py-2.5 text-[13.5px]"
                      >
                        Validate & Save Receivable
                      </button>
                    </div>
                  }
                />
              </form>
            )}

            <ReceiptCard
              top={
                <div className="overflow-x-auto -mx-2 px-2">
                  <table className="w-full text-left border-collapse text-[13.5px]">
                    <thead>
                      <tr className="border-b border-[#0A0B0A]/10 text-[12px] text-[#5C615B]">
                        <th className="py-3 pr-4 font-medium">Debtor</th>
                        <th className="py-3 px-3 font-medium">Original</th>
                        <th className="py-3 px-3 font-medium">Outstanding</th>
                        <th className="py-3 px-3 font-medium">Due Date</th>
                        <th className="py-3 px-3 font-medium">Asset</th>
                        <th className="py-3 px-3 font-medium">Status</th>
                        <th className="py-3 pl-3 text-right font-medium">Actions</th>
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
                          <tr key={r.id}>
                            <td className="py-3.5 pr-4">
                              <div className="font-medium text-[#0A0B0A]">{r.debtor_name}</div>
                              {r.description && (
                                <div className="text-[12px] text-[#5C615B]">{r.description}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-3 font-mono-tabular text-[#5C615B]">
                              {formatMinor(r.original_amount_minor, r.denomination)}
                            </td>
                            <td className="py-3.5 px-3 font-mono-tabular font-semibold">
                              {formatMinor(r.outstanding_amount_minor, r.denomination)}
                            </td>
                            <td className="py-3.5 px-3 font-mono-tabular text-[#5C615B]">
                              {String(r.due_date).slice(0, 10)}
                            </td>
                            <td className="py-3.5 px-3 font-mono-tabular">
                              {r.preferred_settlement_asset}
                            </td>
                            <td className="py-3.5 px-3 capitalize text-[12.5px]">{r.status}</td>
                            <td className="py-3.5 pl-3 text-right space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleGenerateLink(r.id)}
                                className="text-[12px] font-medium px-3 py-1 rounded-full border border-[#0A0B0A]/16 hover:bg-[#0A0B0A] hover:text-[#F5F4EE] transition-colors"
                              >
                                Pay link
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSendWhatsAppReminder(r.id)}
                                className="text-[12px] font-medium px-3 py-1 rounded-full border border-[#0A0B0A]/16 hover:bg-[#D7FF32] transition-colors"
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
              }
              bottom={
                <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                  <span>{receivables.length} receivable(s) in this workspace</span>
                  <span>On-chain verification required before marking paid</span>
                </div>
              }
            />

            {/* Bulk CSV Preview & Validation Receipt */}
            <ReceiptCard
              top={
                <div className="space-y-4">
                  <div className="flex items-center gap-2 font-semibold text-[15.5px]">
                    <FileSpreadsheet className="w-4 h-4" />
                    Bulk CSV Import
                  </div>
                  <textarea
                    rows={4}
                    value={csvText}
                    onChange={(e) => setCsvText(e.target.value)}
                    placeholder="debtor_name,amount,denomination,due_date,contact_channel,contact_value,description&#10;Acme Ltd,150000,NGN,2026-12-20,whatsapp,+2348000001111,December supply"
                    className="w-full rounded-xl border border-[#0A0B0A]/14 p-3.5 font-mono-tabular text-[12.5px] bg-[#F5F4EE]/45"
                  />
                </div>
              }
              bottom={
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCsvPreview}
                      className="rounded-full px-5 py-2 text-[13px] font-medium bg-[#0A0B0A] text-[#F5F4EE]"
                    >
                      Preview & Validate CSV
                    </button>
                    {csvPreview && csvPreview.validCount > 0 && (
                      <button
                        type="button"
                        onClick={handleCsvCommit}
                        className="rounded-full px-5 py-2 text-[13px] font-semibold bg-[#D7FF32] text-[#0A0B0A]"
                      >
                        Import {csvPreview.validCount} Valid Row(s)
                      </button>
                    )}
                  </div>
                  {csvPreview && (
                    <span className="font-mono-tabular text-[12.5px] text-[#5C615B]">
                      Valid: {csvPreview.validCount} · Invalid: {csvPreview.invalidCount} ·
                      Duplicates: {csvPreview.duplicateCount}
                    </span>
                  )}
                </div>
              }
            />
          </div>
        )}

        {/* ==================== TREASURY TAB ==================== */}
        {activeTab === 'treasury' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 min-w-0 space-y-6">
              <ReceiptCard
                top={
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-semibold text-[16px]">
                        <Wallet className="w-4 h-4" />
                        Dedicated Business Treasury
                      </div>
                      {treasury && (
                        <a
                          href={treasury.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F0EFEA] text-[12px] font-medium hover:bg-[#D7FF32] transition-colors"
                        >
                          CeloScan <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {treasury ? (
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0 space-y-2 flex-1">
                          <div className="text-[12px] text-[#5C615B]">
                            Altana Smart Account · Celo Mainnet
                          </div>
                          <div className="font-mono-tabular text-[13px] bg-[#F5F4EE] rounded-xl px-3.5 py-2.5 break-all">
                            {treasury.walletAddress}
                          </div>
                        </div>
                        <ReceiptQrGraphic seed={treasury.walletAddress} size={64} />
                      </div>
                    ) : (
                      <p className="text-[14px] text-[#5C615B]">
                        No treasury wallet provisioned for this workspace yet.
                      </p>
                    )}
                  </div>
                }
                bottom={
                  treasury ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        {(['cNGN', 'USDT', 'CELO'] as const).map((sym) => (
                          <div key={sym} className="min-w-0">
                            <div className="text-[12px] text-[#5C615B]">Verified {sym}</div>
                            <div className="mt-0.5 font-mono-tabular text-[19px] sm:text-[20px] font-semibold truncate">
                              {formatAmount(
                                treasury.verifiedOnChainBalances[sym].formatted,
                                sym === 'CELO' ? 4 : 2,
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="pt-3 border-t border-[#0A0B0A]/10 text-[12px] text-[#5C615B] flex flex-wrap justify-between gap-2">
                        <span>
                          Ledger: {formatAmount(treasury.internalLedgerBalances.cNGN.formatted, 2)}{' '}
                          cNGN · {formatAmount(treasury.internalLedgerBalances.USDT.formatted, 2)}{' '}
                          USD₮
                        </span>
                        <span className="text-[#146C43] font-medium">On-chain authoritative</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[12.5px] text-[#5C615B]">Provision a wallet to begin</div>
                  )
                }
              />

              <ReceiptCard
                top={
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 font-semibold text-[15.5px]">
                      <KeyRound className="w-4 h-4" />
                      Scoped Agent Permissions
                    </div>
                    {permissions.length === 0 ? (
                      <p className="text-[13.5px] text-[#5C615B]">
                        No active spending or conversion session keys granted yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#0A0B0A]/8">
                        {permissions.map((perm) => (
                          <div
                            key={perm.id}
                            className="py-3 flex items-center justify-between gap-4"
                          >
                            <div>
                              <div className="font-mono-tabular text-[13px] font-semibold">
                                {perm.permission_type} · {perm.status}
                              </div>
                              <div className="text-[12px] text-[#5C615B]">
                                Expires: {new Date(perm.expires_at).toLocaleString()}
                              </div>
                            </div>
                            {perm.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleRevokePermission(perm.id)}
                                className="px-3.5 py-1.5 rounded-full text-[12px] font-medium border border-[#B42318] text-[#B42318] hover:bg-[#B42318] hover:text-white transition-colors"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                }
                bottom={
                  <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                    <span>Fail-closed session enforcement</span>
                    <span>1-tx global revocation</span>
                  </div>
                }
              />
            </div>

            {/* Dark Live Textile FX v2 Receipt */}
            <div className="lg:col-span-5 min-w-0">
              <ReceiptCard
                variant="dark"
                top={
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] font-medium text-[#D7FF32]">
                        Textile FX · Live Quote
                      </span>
                      <RefreshCw className="w-4 h-4 text-[#D7FF32]" />
                    </div>
                    <form id="fx-preview-form" onSubmit={handlePreviewFx} className="space-y-3.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          value={fxSource}
                          onChange={(e) => setFxSource(e.target.value as 'USDT' | 'cNGN')}
                          className="w-full min-w-0 rounded-xl bg-[#1A1D1A] border border-[#F5F4EE]/16 px-3.5 py-2.5 text-[13.5px]"
                        >
                          <option value="USDT">USD₮ → cNGN</option>
                          <option value="cNGN">cNGN → USD₮</option>
                        </select>
                        <input
                          value={fxAmount}
                          onChange={(e) => setFxAmount(e.target.value)}
                          className="w-full min-w-0 rounded-xl bg-[#1A1D1A] border border-[#F5F4EE]/16 px-3.5 py-2.5 font-mono-tabular text-[14px]"
                        />
                      </div>
                    </form>

                    {fxResult && (
                      <div className="pt-2 space-y-1.5">
                        <div className="text-[12px] text-[#F5F4EE]/55">Estimated output</div>
                        <div className="font-mono-tabular text-[22px] sm:text-[26px] leading-tight font-semibold text-[#D7FF32] break-words">
                          {formatAmount(fxResult.estimatedOutputFormatted, 2)}{' '}
                          {fxSource === 'USDT' ? 'cNGN' : 'USD₮'}
                        </div>
                        <p className="text-[12.5px] text-[#F5F4EE]/70">
                          {fxResult.policyDecision.explanation}
                        </p>
                      </div>
                    )}
                  </div>
                }
                bottom={
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-[12px] text-[#F5F4EE]/65">
                      <span>Venue fee: {fxResult ? `${(fxResult.feeBps / 100).toFixed(2)}%` : '0.02%'}</span>
                      <span>Policy: {fxResult?.policyDecision.decision ?? 'Checked live'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="submit"
                        form="fx-preview-form"
                        disabled={fxBusy}
                        className="w-full rounded-full border border-[#F5F4EE]/22 text-[#F5F4EE] hover:border-[#D7FF32] py-3 text-[13px] font-medium transition-colors disabled:opacity-50"
                      >
                        {fxBusy ? 'Checking...' : 'Preview Rate'}
                      </button>
                      <button
                        type="button"
                        onClick={handleExecuteFx}
                        disabled={fxBusy}
                        className="w-full rounded-full bg-[#D7FF32] text-[#0A0B0A] py-3 text-[13px] font-semibold disabled:opacity-50"
                      >
                        Convert Now
                      </button>
                    </div>
                  </div>
                }
              />
            </div>
          </div>
        )}

        {/* ==================== OUTLOOK TAB ==================== */}
        {activeTab === 'outlook' && forecast && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              {(['today', '7d', '30d', '90d'] as const).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setHorizon(h);
                    loadWorkspaceData(activeBiz.id, h, scenario);
                  }}
                  className={`px-4 py-1.5 rounded-full text-[13px] font-mono-tabular border transition-colors ${
                    horizon === h
                      ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#0A0B0A]'
                      : 'bg-white border-[#0A0B0A]/14 text-[#5C615B]'
                  }`}
                >
                  {h}
                </button>
              ))}
              <span className="mx-1 text-[#7B807A]">·</span>
              {(['conservative', 'expected', 'optimistic'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setScenario(s);
                    loadWorkspaceData(activeBiz.id, horizon, s);
                  }}
                  className={`px-4 py-1.5 rounded-full text-[13px] capitalize border transition-colors ${
                    scenario === s
                      ? 'bg-[#D7FF32] text-[#0A0B0A] border-[#0A0B0A]/25 font-semibold'
                      : 'bg-white border-[#0A0B0A]/14 text-[#5C615B]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <ReceiptCard
                top={
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-[#5C615B]">Verified Opening Balance</div>
                    <div className="mt-2 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold break-words">
                      {denomSymbol}
                      {formatAmount(forecast.verifiedTreasuryBalances.operatingAssetVerified, 2)}
                    </div>
                  </div>
                }
                bottom={<span className="text-[12px] text-[#146C43] font-medium">Confirmed cash</span>}
              />

              <ReceiptCard
                top={
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-[#5C615B]">
                      Estimated Inflows ({scenario})
                    </div>
                    <div className="mt-2 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold break-words">
                      {denomSymbol}
                      {formatAmount(forecast.forecastEstimate.estimatedInflows, 2)}
                    </div>
                  </div>
                }
                bottom={<span className="text-[12px] text-[#5C615B]">Disputed invoices excluded</span>}
              />

              <ReceiptCard
                variant="dark"
                top={
                  <div className="min-w-0">
                    <div className="text-[12.5px] text-[#D7FF32]">
                      Projected Net Position ({horizon})
                    </div>
                    <div className="mt-2 font-mono-tabular text-[22px] xl:text-[26px] leading-tight font-semibold text-[#D7FF32] break-words">
                      {denomSymbol}
                      {formatAmount(forecast.forecastEstimate.estimatedNetPosition, 2)}
                    </div>
                  </div>
                }
                bottom={
                  <span className="text-[12px] text-[#F5F4EE]/65">
                    After {denomSymbol}
                    {formatAmount(forecast.recordedObligationsInHorizon, 2)} recorded obligations
                  </span>
                }
              />
            </div>

            <div className="rounded-2xl border border-[#9A6700]/30 bg-[#9A6700]/[0.06] p-4 flex items-start gap-3 text-[13.5px]">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <div>{forecast.caveat}</div>
            </div>
          </div>
        )}

        {/* ==================== ACTIVITY TAB ==================== */}
        {activeTab === 'activity' && (
          <ReceiptCard
            top={
              <div className="divide-y divide-[#0A0B0A]/8">
                {auditEvents.length === 0 ? (
                  <div className="py-10 text-center text-[#5C615B]">No activity recorded yet.</div>
                ) : (
                  auditEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-[12.5px] font-semibold text-[#0A0B0A]">
                            {ev.event_type}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#F0EFEA] text-[11px] text-[#5C615B]">
                            {ev.actor_type}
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
            }
            bottom={
              <div className="flex items-center justify-between text-[12.5px] text-[#5C615B]">
                <span>Append-only audit trail · {auditEvents.length} recent event(s)</span>
                <span>Isolated to {activeBiz.name}</span>
              </div>
            }
          />
        )}

        {/* ==================== SETTINGS TAB ==================== */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            {/* Business Workspaces Switcher (moved cleanly from navbar into Settings) */}
            <ReceiptCard
              top={
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-full bg-[#0A0B0A] text-[#D7FF32] font-semibold text-[14px] inline-flex items-center justify-center shrink-0">
                        {(activeBiz.name.trim()[0] ?? 'V').toUpperCase()}
                      </span>
                      <div>
                        <div className="font-semibold text-[16px]">Business Workspaces</div>
                        <div className="text-[12.5px] text-[#5C615B]">
                          Switch between isolated businesses or add a new one
                        </div>
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11.5px] font-medium shrink-0">
                      {businesses.length} workspace{businesses.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {businesses.map((b) => {
                      const isCurrent = b.id === activeBusinessId;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleSwitchBusiness(b.id)}
                          className={`text-left rounded-2xl border px-4 py-3.5 transition-all flex items-center justify-between gap-3 ${
                            isCurrent
                              ? 'border-[#0A0B0A] bg-[#0A0B0A] text-[#F5F4EE]'
                              : 'border-[#0A0B0A]/12 bg-[#F5F4EE]/55 hover:border-[#0A0B0A]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full font-semibold text-[13px] inline-flex items-center justify-center shrink-0 ${
                                isCurrent
                                  ? 'bg-[#D7FF32] text-[#0A0B0A]'
                                  : 'bg-[#0A0B0A]/10 text-[#0A0B0A]'
                              }`}
                            >
                              {(b.name.trim()[0] ?? 'V').toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[14px] font-semibold truncate">{b.name}</div>
                              <div
                                className={`font-mono-tabular text-[11.5px] ${
                                  isCurrent ? 'text-[#F5F4EE]/70' : 'text-[#5C615B]'
                                }`}
                              >
                                {b.operating_denomination} · {isCurrent ? 'Active' : 'Switch'}
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              }
              bottom={
                <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <span className="text-[#5C615B]">
                    Each workspace keeps its own Celo wallet, policies, and receivables
                  </span>
                  <Link
                    href="/connect?newBusiness=1"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0B0A] text-[#F5F4EE] px-4 py-2 text-[12.5px] font-medium hover:bg-[#1a1c1a] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#D7FF32]" />
                    Create isolated business
                  </Link>
                </div>
              }
            />

            <div className="grid md:grid-cols-2 gap-6">
              <ReceiptCard
                top={
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 font-semibold text-[16px]">
                      <ShieldCheck className="w-4 h-4 text-[#146C43]" />
                      Verified Agent Identity (#10237)
                    </div>
                    <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                      Veyra carries a live on-chain identity on Celo Mainnet. Identity proves agent
                      provenance and never grants spending authority over your business treasury.
                    </p>
                  </div>
                }
                bottom={
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-mono-tabular text-[#5C615B]">ERC-8004 · #10237</span>
                    <a
                      href="https://celoscan.io/tx/0x8a230f3b8afe9351e561e1005bae439857df95618da6e4c1f4d4e3a2b3b266a1"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-[#0A0B0A] hover:underline"
                    >
                      View on CeloScan <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                }
              />

              <ReceiptCard
                variant="dark"
                top={
                  <div className="space-y-3">
                    <div className="font-semibold text-[16px]">Operational Safety Controls</div>
                    <p className="text-[13.5px] text-[#F5F4EE]/72 leading-relaxed">
                      Pausing stops all automated debtor reminders and treasury executions for{' '}
                      <strong className="text-[#F5F4EE]">{activeBiz.name}</strong> without affecting
                      any other workspace.
                    </p>
                  </div>
                }
                bottom={
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="w-full rounded-full py-3 px-5 text-[13.5px] font-semibold bg-[#D7FF32] text-[#0A0B0A]"
                  >
                    {activeBiz.agent_paused ? 'Resume Agent Operations' : 'Pause Agent Operations'}
                  </button>
                }
              />
            </div>
          </div>
        )}
      </main>

      {/* Compact Sticky Hummingbird Chat FAB */}
      <Link
        href="/dashboard/chat"
        aria-label="Open Veyra Chat"
        title="Chat with Veyra"
        onMouseEnter={() => setFabHover(true)}
        onMouseLeave={() => setFabHover(false)}
        className="fixed bottom-5 right-5 z-40 group flex items-center justify-center w-12 h-12 rounded-full bg-white border border-[#0A0B0A]/20 shadow-[0_12px_28px_-10px_rgba(10,11,10,0.32)] hover:scale-105 hover:border-[#0A0B0A] hover:bg-[#F5F4EE] transition-all duration-300"
      >
        <VeyraMascot reaction={fabHover ? 'flutter' : 'idle'} size={34} />
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#D7FF32] border-2 border-[#0A0B0A]"
        />
      </Link>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F4EE]" />}>
      <DashboardContent />
    </Suspense>
  );
}
