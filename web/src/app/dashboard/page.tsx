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
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { VeyraLogo } from '@/components/VeyraLogo';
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
    cNGN: { formatted: string; raw: string; contract?: string };
    USDT: { formatted: string; raw: string; contract?: string };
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
  revoke_tx_hash?: string | null;
  limits_json?: Record<string, unknown> | null;
}

interface PayoutHistoryRow {
  id: string;
  recipientName?: string;
  recipientAddress?: string;
  asset?: string;
  amountFormatted?: string;
  txHash?: string;
  explorerUrl?: string;
  createdAt: string;
}

interface DebtorMessageRow {
  id: string;
  receivable_id: string | null;
  debtor_name: string | null;
  debtor_phone: string | null;
  direction: 'inbound' | 'outbound';
  content: string;
  delivery_status: string;
  sent_at: string;
  detected_intent?: string | null;
  receivable_status?: string | null;
}

interface ApprovalRow {
  id: string;
  action_type: string;
  reason: string;
  status: string;
  action_payload_json: Record<string, unknown>;
  created_at: string;
}

interface PolicyRow {
  id: string;
  policy_type: 'collection' | 'arrangement' | 'treasury_conversion' | 'communication';
  version: number;
  configuration_json: Record<string, unknown>;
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

const CELO_NATIVE_ERC20_LOWER = '0x471ece3750da237f93b8e339c536989b8978a438';
const CNGN_DEFAULT_LOWER = '0x17dbc4088b26397572c693622411521a21b3326b';
const USDT_DEFAULT_LOWER = '0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e';
const CELO_MAX_GAS_RESERVE_WEI = BigInt('150000000000000000'); // 0.15 CELO gas safety reserve
const CNGN_FALLBACK_GAS_RESERVE = BigInt('15000000'); // 15 cNGN if CELO balance < 0.15
const USDT_FALLBACK_GAS_RESERVE = BigInt('30000'); // 0.03 USDT if CELO balance < 0.15

function floorRawUnitsToInput(raw: bigint, decimals: number, maxFracDigits: number): string {
  if (raw <= BigInt(0)) return '0';
  const scale = BigInt(10) ** BigInt(decimals);
  const whole = raw / scale;
  const rem = raw % scale;
  if (maxFracDigits <= 0 || rem === BigInt(0)) return whole.toString();
  const padded = rem.toString().padStart(decimals, '0').slice(0, maxFracDigits);
  const trimmed = padded.replace(/0+$/, '');
  return trimmed ? `${whole.toString()}.${trimmed}` : whole.toString();
}

function decimalStringToRawBigInt(val: string, decimals: number): bigint | null {
  const cleaned = val.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const paddedFrac = frac.slice(0, decimals).padEnd(decimals, '0');
  return BigInt(whole) * (BigInt(10) ** BigInt(decimals)) + BigInt(paddedFrac || '0');
}

function getActiveSessionCapRaw(
  asset: 'cNGN' | 'USDT' | 'CELO',
  treasury: TreasuryOverview | null,
  permissions: PermissionRow[],
): { capRaw: bigint; period: string } | null {
  const nowMs = Date.now();
  const activePerms = permissions.filter(
    (p) => p.status === 'active' && new Date(p.expires_at).getTime() > nowMs,
  );
  const activeSession =
    activePerms.find((p) => p.permission_type === 'external_transfer') ||
    activePerms.find((p) => p.permission_type === 'treasury_conversion');

  const targetTokenLower =
    asset === 'CELO'
      ? CELO_NATIVE_ERC20_LOWER
      : asset === 'cNGN'
        ? (treasury?.verifiedOnChainBalances.cNGN?.contract || CNGN_DEFAULT_LOWER).toLowerCase()
        : (treasury?.verifiedOnChainBalances.USDT?.contract || USDT_DEFAULT_LOWER).toLowerCase();

  const limitsJson = activeSession?.limits_json as
    | { spendLimits?: Array<{ token?: string; limitRaw?: string; period?: string }> }
    | null
    | undefined;
  if (limitsJson?.spendLimits && Array.isArray(limitsJson.spendLimits)) {
    const matching = limitsJson.spendLimits.find(
      (s) => s.token && s.token.toLowerCase() === targetTokenLower && s.limitRaw,
    );
    if (matching?.limitRaw) {
      return { capRaw: BigInt(matching.limitRaw), period: matching.period || 'day' };
    }
  }
  return null;
}

function computeMaxSendablePayout(
  asset: 'cNGN' | 'USDT' | 'CELO',
  treasury: TreasuryOverview | null,
  permissions: PermissionRow[],
  policies: PolicyRow[] = [],
): { amount: string; note: string; canSend: boolean } {
  if (!treasury) {
    return { amount: '0', note: 'Loading on-chain balances...', canSend: false };
  }

  const decimals = asset === 'CELO' ? 18 : 6;
  const maxFrac = asset === 'cNGN' ? 2 : 4;
  const celoRaw = BigInt(treasury.verifiedOnChainBalances.CELO?.raw || '0');
  const rawBalance = BigInt(treasury.verifiedOnChainBalances[asset]?.raw || '0');

  let sendableRaw = rawBalance;
  let gasNote = '';

  if (asset === 'CELO') {
    if (rawBalance > CELO_MAX_GAS_RESERVE_WEI) {
      sendableRaw = rawBalance - CELO_MAX_GAS_RESERVE_WEI;
      gasNote = '0.15 CELO reserved for gas';
    } else {
      sendableRaw = BigInt(0);
      gasNote = 'Need >0.15 CELO to cover gas';
    }
  } else if (celoRaw >= CELO_MAX_GAS_RESERVE_WEI) {
    gasNote = 'gas paid from CELO balance';
  } else {
    const reserve = asset === 'cNGN' ? CNGN_FALLBACK_GAS_RESERVE : USDT_FALLBACK_GAS_RESERVE;
    sendableRaw = rawBalance > reserve ? rawBalance - reserve : BigInt(0);
    gasNote = asset === 'cNGN' ? '15 cNGN reserved for gas' : '0.03 USD₮ reserved for gas';
  }

  let capNote = '';
  const sessionCap = getActiveSessionCapRaw(asset, treasury, permissions);
  if (sessionCap && sendableRaw > sessionCap.capRaw) {
    sendableRaw = sessionCap.capRaw;
    capNote = `capped by ${floorRawUnitsToInput(sessionCap.capRaw, decimals, maxFrac)} ${asset}/${sessionCap.period} session limit`;
  }

  const trPolicyCfg = policies.find((p) => p.policy_type === 'treasury_conversion')
    ?.configuration_json as { dailyPayoutCaps?: Record<string, number> } | undefined;
  const policyCapNum = trPolicyCfg?.dailyPayoutCaps?.[asset];
  if (typeof policyCapNum === 'number' && Number.isFinite(policyCapNum) && policyCapNum > 0) {
    const policyCapRaw = decimalStringToRawBigInt(String(policyCapNum), decimals);
    if (policyCapRaw !== null && sendableRaw > policyCapRaw) {
      sendableRaw = policyCapRaw;
      capNote = `capped by ${policyCapNum.toLocaleString()} ${asset}/day Settings limit`;
    }
  }

  const formatted = floorRawUnitsToInput(sendableRaw, decimals, maxFrac);
  const details = [gasNote, capNote].filter(Boolean).join(' · ');
  return {
    amount: formatted,
    note: `Max sendable: ${formatted} ${asset}${details ? ` (${details})` : ''}`,
    canSend: sendableRaw > BigInt(0),
  };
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
  const [messages, setMessages] = useState<DebtorMessageRow[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRow[]>([]);
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [horizon, setHorizon] = useState<'today' | '7d' | '30d' | '90d'>('30d');
  const [scenario, setScenario] = useState<'conservative' | 'expected' | 'optimistic'>('expected');

  // Collections Sweep & Approvals state
  const [sweepBusy, setSweepBusy] = useState(false);
  const [lastSweep, setLastSweep] = useState<{
    evaluated: number;
    sent: Array<{ receivableId: string; debtorName: string }>;
    skipped: Array<{ receivableId: string; debtorName: string; reason: string }>;
  } | null>(null);

  // Outlook Obligation & Owner Draw Affordability state
  const [oblDesc, setOblDesc] = useState('');
  const [oblAmount, setOblAmount] = useState('');
  const [oblDueDate, setOblDueDate] = useState('2026-12-20');
  const [proposedDraw, setProposedDraw] = useState('');

  // Policy Editor state (loaded from active versioned policies)
  const [polMaxReminders, setPolMaxReminders] = useState(5);
  const [polCooldownHrs, setPolCooldownHrs] = useState(48);
  const [polQuietStart, setPolQuietStart] = useState(21);
  const [polQuietEnd, setPolQuietEnd] = useState(8);
  const [polMaxExtDays, setPolMaxExtDays] = useState(14);
  const [polAllowInstalments, setPolAllowInstalments] = useState(true);
  const [polAutoConvert, setPolAutoConvert] = useState(false);
  const [polSaving, setPolSaving] = useState(false);
  const [editingPolicies, setEditingPolicies] = useState(false);
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerPhoneSaving, setOwnerPhoneSaving] = useState(false);
  const [editingOwnerPhone, setEditingOwnerPhone] = useState(false);

  // Owner-configurable Daily Payout Caps (stored in treasury_conversion policy)
  const [capCngn, setCapCngn] = useState('');
  const [capUsdt, setCapUsdt] = useState('');
  const [capCelo, setCapCelo] = useState('');
  const [editingPayoutCaps, setEditingPayoutCaps] = useState(false);
  const [capsSaving, setCapsSaving] = useState(false);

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

  // Off-chain settlement confirmation modal state
  const [offchainTarget, setOffchainTarget] = useState<ReceivableRow | null>(null);
  const [offchainMethod, setOffchainMethod] = useState<'bank_transfer' | 'cash' | 'pos' | 'other'>(
    'bank_transfer',
  );
  const [offchainRef, setOffchainRef] = useState('');
  const [offchainNotify, setOffchainNotify] = useState(true);
  const [offchainBusy, setOffchainBusy] = useState(false);

  // Baileys WhatsApp live device linking state (only shown when backend uses WHATSAPP_PROVIDER=baileys)
  const [waProvider, setWaProvider] = useState<'meta' | 'baileys'>('meta');
  const [baileysCanManage, setBaileysCanManage] = useState(false);
  const [baileysInfo, setBaileysInfo] = useState<{
    status: string;
    connectedPhone: string | null;
    qrDataUrl: string | null;
    lastError: string | null;
  } | null>(null);
  const [baileysResetting, setBaileysResetting] = useState(false);

  // Collapsible list toggles ("See more" / "Show less") so long lists stay compact
  const [showAllPermissions, setShowAllPermissions] = useState(false);
  const [showAllPayouts, setShowAllPayouts] = useState(false);
  const [showAllActivity, setShowAllActivity] = useState(false);
  const [showAllApprovals, setShowAllApprovals] = useState(false);
  const [showAllMessages, setShowAllMessages] = useState(false);

  // FX Preview & Convert state
  const [fxSource, setFxSource] = useState<'USDT' | 'cNGN'>('USDT');
  const [fxAmount, setFxAmount] = useState('5');
  const [fxBusy, setFxBusy] = useState(false);
  const [fxResult, setFxResult] = useState<{
    estimatedOutputFormatted: string;
    feeBps: number;
    policyDecision: { decision: string; explanation: string };
  } | null>(null);

  // Local Stablecoin Supplier Payout state (cNGN / USDT via Altana session key + ERC-8021)
  const [payoutName, setPayoutName] = useState('');
  const [payoutAddr, setPayoutAddr] = useState('');
  const [payoutAsset, setPayoutAsset] = useState<'cNGN' | 'USDT' | 'CELO'>('cNGN');
  const [payoutAmount, setPayoutAmount] = useState('100');
  const [payoutNote, setPayoutNote] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [lastPayout, setLastPayout] = useState<{
    recipientName: string;
    amountFormatted: string;
    asset: string;
    txHash: string;
    explorerUrl: string;
  } | null>(null);
  const [payoutHistory, setPayoutHistory] = useState<PayoutHistoryRow[]>([]);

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
        const [recvRes, prioRes, fcRes, actRes, permRes, trSettled, colSettled, polSettled, paySettled] =
          await Promise.all([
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
            apiRequest<{
              messages?: DebtorMessageRow[];
              approvals?: ApprovalRow[];
            }>(`/api/v1/businesses/${bizId}/collections`).catch(() => null),
            apiRequest<{ policies: PolicyRow[] }>(`/api/v1/businesses/${bizId}/policies`).catch(
              () => null,
            ),
            apiRequest<{ payouts: PayoutHistoryRow[] }>(
              `/api/v1/businesses/${bizId}/treasury/payouts`,
            ).catch(() => null),
          ]);
        setReceivables(recvRes.receivables);
        setPriorities(prioRes.priorities);
        setForecast(fcRes.forecast);
        setAuditEvents(actRes.events);
        setPermissions(permRes.permissions);
        setPayoutHistory(paySettled?.payouts ?? []);
        if (trSettled) setTreasury(trSettled);
        if (colSettled) {
          setMessages(colSettled.messages ?? []);
          setApprovals(colSettled.approvals ?? []);
        }
        if (polSettled?.policies) {
          setPolicies(polSettled.policies);
          const colP = polSettled.policies.find((p) => p.policy_type === 'collection')?.configuration_json;
          const commP = polSettled.policies.find((p) => p.policy_type === 'communication')?.configuration_json;
          const arrP = polSettled.policies.find((p) => p.policy_type === 'arrangement')?.configuration_json;
          const trP = polSettled.policies.find((p) => p.policy_type === 'treasury_conversion')?.configuration_json;
          if (colP) {
            if (typeof colP.maxRemindersPerReceivable === 'number') setPolMaxReminders(colP.maxRemindersPerReceivable);
            if (typeof colP.minHoursBetweenReminders === 'number') setPolCooldownHrs(colP.minHoursBetweenReminders);
          }
          if (commP) {
            if (typeof commP.quietHoursStartHour === 'number') setPolQuietStart(commP.quietHoursStartHour);
            if (typeof commP.quietHoursEndHour === 'number') setPolQuietEnd(commP.quietHoursEndHour);
          }
          if (arrP) {
            if (typeof arrP.maxExtensionDays === 'number') setPolMaxExtDays(arrP.maxExtensionDays);
            if (typeof arrP.allowAutonomousInstalments === 'boolean') setPolAllowInstalments(arrP.allowAutonomousInstalments);
          }
          if (trP) {
            if (typeof trP.autoConvertOnCollection === 'boolean') {
              setPolAutoConvert(trP.autoConvertOnCollection);
            }
            const caps = trP.dailyPayoutCaps as Record<string, number> | undefined;
            setCapCngn(caps?.cNGN && caps.cNGN > 0 ? String(caps.cNGN) : '');
            setCapUsdt(caps?.USDT && caps.USDT > 0 ? String(caps.USDT) : '');
            setCapCelo(caps?.CELO && caps.CELO > 0 ? String(caps.CELO) : '');
          }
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

  // Auto-dismiss floating toasts cleanly after 4.5s
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);

  // Fetch Baileys status on Settings & Collections tabs (and poll every 4s on Settings for QR updates)
  useEffect(() => {
    if ((activeTab !== 'settings' && activeTab !== 'collections') || bootLoading) return;
    let cancelled = false;
    const fetchWaStatus = async () => {
      try {
        const res = await apiRequest<{
          provider: 'meta' | 'baileys';
          canManage?: boolean;
          baileys: {
            status: string;
            connectedPhone: string | null;
            qrDataUrl: string | null;
            lastError: string | null;
          };
        }>('/api/v1/webhooks/whatsapp/baileys/status');
        if (!cancelled) {
          setWaProvider(res.provider);
          setBaileysCanManage(Boolean(res.canManage));
          setBaileysInfo(res.baileys);
        }
      } catch {
        // ignore if endpoint unavailable
      }
    };
    void fetchWaStatus();
    if (activeTab !== 'settings') {
      return () => {
        cancelled = true;
      };
    }
    const timer = setInterval(() => {
      void fetchWaStatus();
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeTab, bootLoading]);

  useEffect(() => {
    const token = getStoredAuthToken();
    if (!token) {
      router.replace('/connect');
      return;
    }

    Promise.all([
      apiRequest<{ businesses: BusinessRow[] }>('/api/v1/businesses'),
      apiRequest<{ user?: { whatsappPhone?: string | null } }>('/api/v1/auth/me').catch(() => ({
        user: undefined,
      })),
    ])
      .then(async ([res, meRes]) => {
        if (meRes.user?.whatsappPhone) {
          setOwnerPhone(meRes.user.whatsappPhone);
          setEditingOwnerPhone(false);
        } else {
          setEditingOwnerPhone(true);
        }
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

  async function handleSaveOwnerPhone(e: React.FormEvent) {
    e.preventDefault();
    if (!ownerPhone.trim()) return;
    setOwnerPhoneSaving(true);
    try {
      const res = await apiRequest<{ user: { whatsappPhone: string | null } }>(
        '/api/v1/auth/whatsapp-phone',
        {
          method: 'POST',
          body: { whatsappPhone: ownerPhone.trim() },
        },
      );
      if (res.user?.whatsappPhone) setOwnerPhone(res.user.whatsappPhone);
      setEditingOwnerPhone(false);
      setNotice({
        kind: 'ok',
        text: 'Owner WhatsApp number saved. Messages from this number route straight to your Veyra agent.',
      });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not update WhatsApp number',
      });
    } finally {
      setOwnerPhoneSaving(false);
    }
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

  function openOffchainModal(r: ReceivableRow) {
    setOffchainTarget(r);
    setOffchainMethod('bank_transfer');
    setOffchainRef('');
    setOffchainNotify(true);
  }

  async function handleConfirmOffChainSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz || !offchainTarget) return;
    setOffchainBusy(true);
    try {
      const res = await apiRequest<{ settledFormatted: string; method: string }>(
        `/api/v1/businesses/${activeBiz.id}/receivables/${offchainTarget.id}/mark-paid-offchain`,
        {
          method: 'POST',
          body: {
            method: offchainMethod,
            ...(offchainRef.trim() ? { reference: offchainRef.trim() } : {}),
            notifyDebtor: offchainNotify,
          },
        },
      );
      setNotice({
        kind: 'ok',
        text: `Marked ${offchainTarget.debtor_name} paid off-chain (${offchainTarget.denomination} ${res.settledFormatted}). Reminders stopped; on-chain Celo drift stays 0.`,
      });
      setOffchainTarget(null);
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to confirm off-chain payment',
      });
    } finally {
      setOffchainBusy(false);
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

  async function handleSupplierPayout(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz || !payoutName.trim() || !payoutAddr.trim() || !payoutAmount.trim()) return;
    setPayoutBusy(true);
    setLastPayout(null);
    try {
      const res = await apiRequest<{
        status: string;
        recipientName: string;
        amountFormatted: string;
        asset: string;
        txHash?: string;
        explorerUrl?: string;
      }>(`/api/v1/businesses/${activeBiz.id}/treasury/payout`, {
        method: 'POST',
        body: {
          recipientName: payoutName.trim(),
          recipientAddress: payoutAddr.trim(),
          asset: payoutAsset,
          amountDecimal: payoutAmount.trim(),
          ...(payoutNote.trim() ? { note: payoutNote.trim() } : {}),
        },
      });
      if (res.txHash && res.explorerUrl) {
        setLastPayout({
          recipientName: res.recipientName,
          amountFormatted: res.amountFormatted,
          asset: res.asset,
          txHash: res.txHash,
          explorerUrl: res.explorerUrl,
        });
      }
      setNotice({
        kind: 'ok',
        text: `Sent ${formatAmount(res.amountFormatted, 2)} ${res.asset} to ${res.recipientName} on Celo (ERC-8021 tagged).`,
      });
      setPayoutName('');
      setPayoutAddr('');
      setPayoutNote('');
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Payout blocked or failed',
      });
    } finally {
      setPayoutBusy(false);
    }
  }

  async function handleRunSweep() {
    if (!activeBiz) return;
    setSweepBusy(true);
    setNotice(null);
    try {
      const res = await apiRequest<{
        evaluated: number;
        sent: Array<{ receivableId: string; debtorName: string }>;
        skipped: Array<{ receivableId: string; debtorName: string; reason: string }>;
      }>(`/api/v1/businesses/${activeBiz.id}/collections/sweep`, {
        method: 'POST',
        body: { maxMessages: 10 },
      });
      setLastSweep(res);
      setNotice({
        kind: 'ok',
        text: `Collection sweep finished: ${res.sent.length} WhatsApp reminder(s) sent, ${res.skipped.length} skipped by policy.`,
      });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Collection sweep failed' });
    } finally {
      setSweepBusy(false);
    }
  }

  async function handleDecideApproval(approvalId: string, decision: 'approved' | 'rejected') {
    if (!activeBiz) return;
    try {
      await apiRequest(`/api/v1/businesses/${activeBiz.id}/approvals/${approvalId}/decide`, {
        method: 'POST',
        body: { decision },
      });
      setNotice({
        kind: 'ok',
        text: decision === 'approved' ? 'Escalated request approved.' : 'Escalated request rejected.',
      });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Decision failed' });
    }
  }

  async function handleCreateObligation(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz || !oblDesc.trim() || !oblAmount.trim()) return;
    try {
      await apiRequest(`/api/v1/businesses/${activeBiz.id}/obligations`, {
        method: 'POST',
        body: {
          description: oblDesc.trim(),
          amount: oblAmount.trim(),
          denomination: activeBiz.operating_denomination,
          dueDate: oblDueDate,
        },
      });
      setOblDesc('');
      setOblAmount('');
      setNotice({ kind: 'ok', text: 'Business obligation recorded and reflected in your outlook.' });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to record obligation' });
    }
  }

  async function handleSavePolicies(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz) return;
    setPolSaving(true);
    try {
      const colCfg = policies.find((p) => p.policy_type === 'collection')?.configuration_json ?? {};
      const commCfg = policies.find((p) => p.policy_type === 'communication')?.configuration_json ?? {};
      const arrCfg = policies.find((p) => p.policy_type === 'arrangement')?.configuration_json ?? {};
      const trCfg = policies.find((p) => p.policy_type === 'treasury_conversion')?.configuration_json ?? {};

      await Promise.all([
        apiRequest(`/api/v1/businesses/${activeBiz.id}/policies/collection`, {
          method: 'PATCH',
          body: {
            ...colCfg,
            maxRemindersPerReceivable: Number(polMaxReminders),
            minHoursBetweenReminders: Number(polCooldownHrs),
          },
        }),
        apiRequest(`/api/v1/businesses/${activeBiz.id}/policies/communication`, {
          method: 'PATCH',
          body: {
            ...commCfg,
            quietHoursStartHour: Number(polQuietStart),
            quietHoursEndHour: Number(polQuietEnd),
          },
        }),
        apiRequest(`/api/v1/businesses/${activeBiz.id}/policies/arrangement`, {
          method: 'PATCH',
          body: {
            ...arrCfg,
            maxExtensionDays: Number(polMaxExtDays),
            allowAutonomousInstalments: polAllowInstalments,
          },
        }),
        apiRequest(`/api/v1/businesses/${activeBiz.id}/policies/treasury_conversion`, {
          method: 'PATCH',
          body: {
            ...trCfg,
            autoConvertOnCollection: polAutoConvert,
          },
        }),
      ]);
      setEditingPolicies(false);
      setNotice({ kind: 'ok', text: 'Collection and treasury policies saved as new active versions.' });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to save policies' });
    } finally {
      setPolSaving(false);
    }
  }

  async function handleSavePayoutCaps(e: React.FormEvent) {
    e.preventDefault();
    if (!activeBiz) return;
    setCapsSaving(true);
    try {
      const trCfg =
        policies.find((p) => p.policy_type === 'treasury_conversion')?.configuration_json ?? {};
      const parsePositive = (v: string) => {
        const n = Number(v.replace(/,/g, '').trim());
        return Number.isFinite(n) && n > 0 ? n : undefined;
      };
      const nextCaps: Record<string, number> = {};
      const cngnVal = parsePositive(capCngn);
      const usdtVal = parsePositive(capUsdt);
      const celoVal = parsePositive(capCelo);
      if (cngnVal !== undefined) nextCaps.cNGN = cngnVal;
      if (usdtVal !== undefined) nextCaps.USDT = usdtVal;
      if (celoVal !== undefined) nextCaps.CELO = celoVal;

      await apiRequest(`/api/v1/businesses/${activeBiz.id}/policies/treasury_conversion`, {
        method: 'PATCH',
        body: {
          ...trCfg,
          dailyPayoutCaps: nextCaps,
        },
      });
      setEditingPayoutCaps(false);
      setNotice({ kind: 'ok', text: 'Daily payout caps updated and enforced immediately.' });
      await loadWorkspaceData(activeBiz.id);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save daily payout caps',
      });
    } finally {
      setCapsSaving(false);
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
                              {r.status !== 'paid' && (
                                <>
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
                                  <button
                                    type="button"
                                    onClick={() => openOffchainModal(r)}
                                    title="Confirm direct bank transfer or cash payment without touching on-chain Celo balance"
                                    className="text-[12px] font-medium px-3 py-1 rounded-full border border-[#146C43]/30 text-[#146C43] hover:bg-[#146C43] hover:text-white transition-colors"
                                  >
                                    Paid off-chain
                                  </button>
                                </>
                              )}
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
                  <span>On-chain verification or explicit owner bank/cash confirmation required before marking paid</span>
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

        {/* ==================== COLLECTIONS TAB ==================== */}
        {activeTab === 'collections' && (
          <div className="space-y-6">
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              {/* Autonomous Follow-Up Sweep Receipt */}
              <div className="lg:col-span-5 min-w-0">
                <ReceiptCard
                  variant="dark"
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium text-[#D7FF32]">
                          Autonomous Debtor Outreach
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#F5F4EE]/12 font-mono-tabular text-[11px]">
                          {priorities.length} open
                        </span>
                      </div>
                      <h2 className="text-[20px] font-semibold tracking-[-0.025em]">
                        Policy-Checked WhatsApp Sweep
                      </h2>
                      <p className="text-[13.5px] leading-relaxed text-[#F5F4EE]/72">
                        Evaluates open and overdue receivables in priority order, sends polite
                        WhatsApp reminders with fixed Celo payment links, and automatically skips
                        disputed, opted-out, quiet-hour, or promised accounts.
                      </p>

                      {lastSweep && (
                        <div className="rounded-2xl bg-[#1A1D1A] border border-[#F5F4EE]/12 p-3.5 space-y-2 text-[12.5px]">
                          <div className="flex items-center justify-between">
                            <span className="text-[#F5F4EE]/70">Last sweep</span>
                            <span className="font-mono-tabular text-[#D7FF32]">
                              {lastSweep.sent.length} sent · {lastSweep.skipped.length} skipped
                            </span>
                          </div>
                          {lastSweep.skipped.slice(0, 4).map((s) => (
                            <div key={s.receivableId} className="text-[#F5F4EE]/65 break-words">
                              • {s.debtorName}: {s.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  }
                  bottom={
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={sweepBusy || activeBiz.agent_paused}
                        onClick={handleRunSweep}
                        className="w-full rounded-full bg-[#D7FF32] text-[#0A0B0A] py-3 px-5 text-[13.5px] font-semibold disabled:opacity-45"
                      >
                        {activeBiz.agent_paused
                          ? 'Agent Paused (Resume in Settings)'
                          : sweepBusy
                            ? 'Running WhatsApp Sweep...'
                            : 'Run Collection Sweep Now'}
                      </button>
                      {!baileysCanManage &&
                        (() => {
                          const botDigits = (
                            baileysInfo?.connectedPhone ||
                            process.env.NEXT_PUBLIC_WHATSAPP_BOT_NUMBER ||
                            '2348125325054'
                          ).replace(/\D/g, '');
                          if (!botDigits) return null;
                          return (
                            <a
                              href={`https://wa.me/${botDigits}?text=${encodeURIComponent('Hi Veyra, show my business summary')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#F5F4EE]/22 text-[#F5F4EE] hover:border-[#D7FF32] hover:text-[#D7FF32] py-2.5 px-5 text-[13px] font-medium transition-colors"
                            >
                              Message Veyra on WhatsApp
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          );
                        })()}
                    </div>
                  }
                />
              </div>

              {/* Pending Owner Approvals Queue Receipt */}
              <div className="lg:col-span-7 min-w-0">
                <ReceiptCard
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">
                            Owner Approvals & Escalations
                          </h2>
                          <p className="text-[12.5px] text-[#5C615B]">
                            Disputes, discounts, and out-of-policy debtor requests stop here
                          </p>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11.5px] font-medium shrink-0">
                          {approvals.filter((a) => a.status === 'pending').length} pending
                        </span>
                      </div>

                      {approvals.length === 0 ? (
                        <div className="py-8 text-center text-[13.5px] text-[#5C615B]">
                          No escalated debtor requests right now. Routine follow-ups stay inside
                          your approved rules.
                        </div>
                      ) : (
                        <div className="divide-y divide-[#0A0B0A]/8">
                          {(showAllApprovals ? approvals : approvals.slice(0, 3)).map((ap) => (
                            <div key={ap.id} className="py-3.5 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono-tabular text-[12px] font-semibold uppercase tracking-[0.04em] text-[#0A0B0A]">
                                  {ap.action_type.replace(/_/g, ' ')}
                                </span>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium capitalize ${
                                    ap.status === 'pending'
                                      ? 'bg-[#9A6700]/12 text-[#9A6700]'
                                      : ap.status === 'approved'
                                        ? 'bg-[#146C43]/12 text-[#146C43]'
                                        : 'bg-[#B42318]/12 text-[#B42318]'
                                  }`}
                                >
                                  {ap.status}
                                </span>
                              </div>
                              <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                                {ap.reason}
                              </p>
                              {typeof ap.action_payload_json?.debtorMessage === 'string' && (
                                <div className="rounded-xl bg-[#F5F4EE] px-3.5 py-2 text-[12.5px] text-[#0A0B0A]">
                                  “{ap.action_payload_json.debtorMessage}”
                                </div>
                              )}
                              {ap.status === 'pending' && (
                                <div className="pt-1 flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleDecideApproval(ap.id, 'approved')}
                                    className="px-4 py-1.5 rounded-full bg-[#0A0B0A] text-[#D7FF32] text-[12px] font-semibold"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDecideApproval(ap.id, 'rejected')}
                                    className="px-4 py-1.5 rounded-full border border-[#0A0B0A]/18 text-[12px] font-medium hover:border-[#B42318] hover:text-[#B42318] transition-colors"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {approvals.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllApprovals((v) => !v)}
                          className="w-full rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] py-2 text-[12.5px] font-medium text-[#0A0B0A] transition-colors"
                        >
                          {showAllApprovals
                            ? 'Show less'
                            : `See more (${approvals.length - 3} more)`}
                        </button>
                      )}
                    </div>
                  }
                  bottom={
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#5C615B]">
                      <span>Disputed invoices pause automatically until resolved</span>
                      <span>Owner authority enforced</span>
                    </div>
                  }
                />
              </div>
            </div>

            {/* Live Two-Way Debtor WhatsApp Conversation Feed */}
            <ReceiptCard
              top={
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">
                        Debtor WhatsApp Conversations
                      </h2>
                      <p className="text-[12.5px] text-[#5C615B]">
                        Every reminder Veyra sent and every live debtor reply with detected intent
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#F0EFEA] font-mono-tabular text-[11.5px] font-medium shrink-0">
                      {messages.length} message{messages.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {messages.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <div className="text-[14.5px] font-medium">No debtor messages yet</div>
                      <p className="text-[13px] text-[#5C615B] max-w-md mx-auto">
                        Add a receivable with a debtor WhatsApp number and tap “Run Collection Sweep
                        Now” or click “WhatsApp” on any invoice to start live two-way recovery.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[#0A0B0A]/8">
                      {(showAllMessages ? messages : messages.slice(0, 4)).map((m) => (
                        <div key={m.id} className="py-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[14px] text-[#0A0B0A]">
                                {m.debtor_name ?? 'Debtor'}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                                  m.direction === 'outbound'
                                    ? 'bg-[#0A0B0A] text-[#D7FF32]'
                                    : 'bg-[#F0EFEA] text-[#0A0B0A]'
                                }`}
                              >
                                {m.direction === 'outbound' ? 'Veyra → Debtor' : 'Debtor → Veyra'}
                              </span>
                              {m.detected_intent && (
                                <span className="px-2.5 py-0.5 rounded-full bg-[#146C43]/10 text-[#146C43] font-mono-tabular text-[11px] font-medium">
                                  {m.detected_intent.replace(/_/g, ' ')}
                                </span>
                              )}
                            </div>
                            <span className="font-mono-tabular text-[11.5px] text-[#7B807A]">
                              {new Date(m.sent_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[13.5px] text-[#5C615B] leading-relaxed whitespace-pre-wrap break-words">
                            {m.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  {messages.length > 4 && (
                    <button
                      type="button"
                      onClick={() => setShowAllMessages((v) => !v)}
                      className="w-full rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] py-2 text-[12.5px] font-medium text-[#0A0B0A] transition-colors"
                    >
                      {showAllMessages
                        ? 'Show less'
                        : `See more (${messages.length - 4} more)`}
                    </button>
                  )}
                </div>
              }
              bottom={
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#5C615B]">
                  <span>WhatsApp Business Cloud API · Two-way live routing</span>
                  <span>Replies with a Celo tx hash verify on-chain automatically</span>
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
                        {(showAllPermissions ? permissions : permissions.slice(0, 3)).map((perm) => (
                          <div
                            key={perm.id}
                            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-tabular text-[13px] font-semibold">
                                  {perm.permission_type}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    perm.status === 'active'
                                      ? 'bg-[#146C43]/12 text-[#146C43]'
                                      : perm.status === 'revoked'
                                        ? 'bg-[#B42318]/12 text-[#B42318]'
                                        : 'bg-[#F0EFEA] text-[#5C615B]'
                                  }`}
                                >
                                  {perm.status}
                                </span>
                              </div>
                              <div className="text-[12px] text-[#5C615B]">
                                Expires: {new Date(perm.expires_at).toLocaleString()}
                              </div>
                              <div className="flex flex-wrap items-center gap-3 text-[11.5px] font-mono-tabular">
                                {perm.grant_tx_hash && (
                                  <a
                                    href={`https://celoscan.io/tx/${perm.grant_tx_hash}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#0A0B0A] underline"
                                  >
                                    Grant: {perm.grant_tx_hash.slice(0, 10)}...{' '}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                {perm.revoke_tx_hash && (
                                  <a
                                    href={`https://celoscan.io/tx/${perm.revoke_tx_hash}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#B42318] underline"
                                  >
                                    Revoke: {perm.revoke_tx_hash.slice(0, 10)}...{' '}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                            {perm.status === 'active' && (
                              <button
                                type="button"
                                onClick={() => handleRevokePermission(perm.id)}
                                className="shrink-0 px-3.5 py-1.5 rounded-full text-[12px] font-medium border border-[#B42318] text-[#B42318] hover:bg-[#B42318] hover:text-white transition-colors"
                              >
                                Revoke
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {permissions.length > 3 && (
                      <button
                        type="button"
                        onClick={() => setShowAllPermissions((v) => !v)}
                        className="w-full rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] py-2 text-[12.5px] font-medium text-[#0A0B0A] transition-colors"
                      >
                        {showAllPermissions
                          ? 'Show less'
                          : `See more (${permissions.length - 3} more)`}
                      </button>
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

              {payoutHistory.length > 0 && (
                <ReceiptCard
                  top={
                    <div className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-[15.5px]">
                          Verified External Payouts
                        </div>
                        <span className="text-[11.5px] font-mono-tabular px-2.5 py-0.5 rounded-full bg-[#F0EFEA] text-[#5C615B]">
                          {payoutHistory.length} on-chain
                        </span>
                      </div>
                      <div className="divide-y divide-[#0A0B0A]/8">
                        {(showAllPayouts ? payoutHistory : payoutHistory.slice(0, 3)).map((p) => (
                          <div
                            key={p.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-[13px]"
                          >
                            <div className="min-w-0">
                              <div className="font-medium truncate">
                                {p.recipientName || 'External Recipient'}
                              </div>
                              <div className="text-[11.5px] text-[#5C615B] font-mono-tabular">
                                {new Date(p.createdAt).toLocaleString()}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-mono-tabular font-semibold">
                                {formatAmount(p.amountFormatted, 2)} {p.asset || 'cNGN'}
                              </div>
                              {p.txHash && (
                                <a
                                  href={p.explorerUrl || `https://celoscan.io/tx/${p.txHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#146C43] underline"
                                >
                                  {p.txHash.slice(0, 10)}... <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                      {payoutHistory.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllPayouts((v) => !v)}
                          className="w-full rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] py-2 text-[12.5px] font-medium text-[#0A0B0A] transition-colors"
                        >
                          {showAllPayouts
                            ? 'Show less'
                            : `See more (${payoutHistory.length - 3} more)`}
                        </button>
                      )}
                    </div>
                  }
                  bottom={
                    <div className="flex items-center justify-between text-[12px] text-[#5C615B]">
                      <span>ERC-8021 tagged payouts</span>
                      <span>Zero ledger drift</span>
                    </div>
                  }
                />
              )}
            </div>

            {/* Dark Live Textile FX v2 Receipt + Local Stablecoin Supplier Payout */}
            <div className="lg:col-span-5 min-w-0 space-y-6">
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

              {/* Local Stablecoin Supplier Payout Card */}
              <form onSubmit={handleSupplierPayout}>
                <ReceiptCard
                  top={
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-[15px] font-semibold">
                            Pay Supplier / External Payout
                          </div>
                          <p className="text-[12px] text-[#5C615B]">
                            Send cNGN, USD₮, or CELO from your Altana smart wallet within session caps
                          </p>
                        </div>
                        <span className="text-[11px] font-mono-tabular px-2.5 py-1 rounded-full bg-[#0A0B0A] text-[#D7FF32]">
                          ERC-8021
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        <input
                          required
                          placeholder="Recipient / Supplier name"
                          value={payoutName}
                          onChange={(e) => setPayoutName(e.target.value)}
                          className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 px-3.5 py-2.5 text-[13.5px]"
                        />
                        <input
                          required
                          placeholder="External Celo wallet (0x...)"
                          value={payoutAddr}
                          onChange={(e) => setPayoutAddr(e.target.value)}
                          className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 px-3.5 py-2.5 text-[13px] font-mono-tabular"
                        />
                        <div className="space-y-1.5">
                          <div className="grid grid-cols-2 gap-2.5">
                            <select
                              value={payoutAsset}
                              onChange={(e) =>
                                setPayoutAsset(e.target.value as 'cNGN' | 'USDT' | 'CELO')
                              }
                              className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 px-3.5 py-2.5 text-[13.5px]"
                            >
                              <option value="cNGN">cNGN (Naira)</option>
                              <option value="USDT">USD₮ (Dollars)</option>
                              <option value="CELO">CELO (Native)</option>
                            </select>
                            {(() => {
                              const maxInfo = computeMaxSendablePayout(
                                payoutAsset,
                                treasury,
                                permissions,
                                policies,
                              );
                              return (
                                <div className="relative flex items-center">
                                  <input
                                    required
                                    placeholder="Amount (e.g. 200)"
                                    value={payoutAmount}
                                    onChange={(e) => setPayoutAmount(e.target.value)}
                                    className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 pl-3.5 pr-16 py-2.5 text-[13.5px] font-mono-tabular"
                                  />
                                  <button
                                    type="button"
                                    disabled={!maxInfo.canSend}
                                    onClick={() => setPayoutAmount(maxInfo.amount)}
                                    title={maxInfo.note}
                                    className="absolute right-2 rounded-lg bg-[#0A0B0A] text-[#D7FF32] hover:bg-[#1E221D] px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors disabled:opacity-35"
                                  >
                                    MAX
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                          <div className="text-[11px] text-[#5C615B] font-mono-tabular px-0.5">
                            {computeMaxSendablePayout(payoutAsset, treasury, permissions, policies).note}
                          </div>
                        </div>
                        <input
                          placeholder="Optional note (e.g. Packaging restock)"
                          value={payoutNote}
                          onChange={(e) => setPayoutNote(e.target.value)}
                          className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 px-3.5 py-2 text-[13px]"
                        />
                      </div>

                      {lastPayout && (
                        <div className="rounded-xl bg-[#146C43]/[0.08] border border-[#146C43]/30 px-3.5 py-2.5 text-[12.5px] space-y-1">
                          <div className="font-semibold text-[#146C43]">
                            ✓ Paid {formatAmount(lastPayout.amountFormatted, 2)} {lastPayout.asset}{' '}
                            to {lastPayout.recipientName}
                          </div>
                          <a
                            href={lastPayout.explorerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono-tabular text-[#0A0B0A] underline break-all"
                          >
                            {lastPayout.txHash.slice(0, 18)}... <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  }
                  bottom={
                    <button
                      type="submit"
                      disabled={payoutBusy}
                      className="w-full rounded-full bg-[#0A0B0A] text-[#D7FF32] py-3 text-[13px] font-semibold disabled:opacity-50"
                    >
                      {payoutBusy ? 'Executing on Celo...' : `Send ${payoutAsset} via Altana Session`}
                    </button>
                  }
                />
              </form>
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

            {/* Record Business Obligation + Owner Draw Affordability Check */}
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 min-w-0">
                <form onSubmit={handleCreateObligation}>
                  <ReceiptCard
                    top={
                      <div className="space-y-4">
                        <div>
                          <h2 className="text-[16px] font-semibold">Record Business Obligation</h2>
                          <p className="text-[12.5px] text-[#5C615B]">
                            Log upcoming supplier bills, payroll, or rent to sharpen your net runway
                          </p>
                        </div>
                        <div className="space-y-3">
                          <input
                            required
                            value={oblDesc}
                            onChange={(e) => setOblDesc(e.target.value)}
                            placeholder="Description (e.g. Monthly supplier restock)"
                            className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px]"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              required
                              value={oblAmount}
                              onChange={(e) => setOblAmount(e.target.value)}
                              placeholder={`Amount (${activeBiz.operating_denomination})`}
                              className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 font-mono-tabular text-[13.5px]"
                            />
                            <input
                              required
                              type="date"
                              value={oblDueDate}
                              onChange={(e) => setOblDueDate(e.target.value)}
                              className="w-full min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 font-mono-tabular text-[13.5px]"
                            />
                          </div>
                        </div>
                      </div>
                    }
                    bottom={
                      <button
                        type="submit"
                        className="w-full rounded-full bg-[#0A0B0A] text-[#D7FF32] py-2.5 px-5 text-[13.5px] font-semibold"
                      >
                        Add Obligation to Outlook
                      </button>
                    }
                  />
                </form>
              </div>

              <div className="lg:col-span-6 min-w-0">
                {(() => {
                  const verifiedCash = Number(
                    String(forecast.verifiedTreasuryBalances.operatingAssetVerified).replace(/,/g, ''),
                  );
                  const obligationsNum = Number(
                    String(forecast.recordedObligationsInHorizon).replace(/,/g, ''),
                  );
                  const drawNum = Number(proposedDraw.replace(/,/g, ''));
                  const availableAfterObligations = Math.max(0, verifiedCash - obligationsNum);
                  const hasDraw = Number.isFinite(drawNum) && drawNum > 0;
                  const affordableFromVerified = hasDraw && drawNum <= availableAfterObligations;
                  return (
                    <ReceiptCard
                      variant="dark"
                      top={
                        <div className="space-y-4">
                          <div>
                            <div className="text-[12.5px] font-medium text-[#D7FF32]">
                              Owner Draw Affordability Check
                            </div>
                            <h2 className="mt-1 text-[17px] font-semibold">
                              Can the business afford a salary or draw?
                            </h2>
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={proposedDraw}
                            onChange={(e) => setProposedDraw(e.target.value)}
                            placeholder={`Proposed owner draw in ${activeBiz.operating_denomination}`}
                            className="w-full min-w-0 rounded-xl bg-[#1A1D1A] border border-[#F5F4EE]/16 focus:border-[#D7FF32] focus:outline-none px-4 py-2.5 font-mono-tabular text-[15px] text-[#F5F4EE]"
                          />
                          {hasDraw && (
                            <div
                              className={`rounded-xl px-4 py-3 text-[13px] leading-relaxed ${
                                affordableFromVerified
                                  ? 'bg-[#146C43]/25 text-[#D7FF32]'
                                  : 'bg-[#B42318]/25 text-[#F5F4EE]'
                              }`}
                            >
                              {affordableFromVerified
                                ? `Affordable from verified cash alone. After recorded obligations (${denomSymbol}${formatAmount(String(obligationsNum), 2)}), ${denomSymbol}${formatAmount(String(availableAfterObligations - drawNum), 2)} remains in business treasury.`
                                : `Not covered by verified cash after obligations (${denomSymbol}${formatAmount(String(availableAfterObligations), 2)} free). Wait for verified settlements before taking this draw.`}
                            </div>
                          )}
                        </div>
                      }
                      bottom={
                        <span className="text-[12px] text-[#F5F4EE]/65">
                          Business treasury funds remain strictly separate from personal funds.
                        </span>
                      }
                    />
                  );
                })()}
              </div>
            </div>

            <div className="rounded-2xl border border-[#9A6700]/25 bg-[#9A6700]/[0.05] px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[#5C615B]">
              <AlertTriangle className="w-4 h-4 text-[#9A6700] shrink-0 mt-0.5" />
              <div>{forecast.caveat}</div>
            </div>
          </div>
        )}

        {/* ==================== ACTIVITY TAB ==================== */}
        {activeTab === 'activity' && (
          <ReceiptCard
            top={
              <div className="space-y-3">
                <div className="divide-y divide-[#0A0B0A]/8">
                  {auditEvents.length === 0 ? (
                    <div className="py-10 text-center text-[#5C615B]">No activity recorded yet.</div>
                  ) : (
                    (showAllActivity ? auditEvents : auditEvents.slice(0, 8)).map((ev) => (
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
                {auditEvents.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllActivity((v) => !v)}
                    className="w-full rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] py-2 text-[12.5px] font-medium text-[#0A0B0A] transition-colors"
                  >
                    {showAllActivity
                      ? 'Show less'
                      : `See more (${auditEvents.length - 8} more)`}
                  </button>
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

            {/* Baileys WhatsApp Live Device Link (only shown when WHATSAPP_PROVIDER=baileys) */}
            {waProvider === 'baileys' && baileysInfo && (
              <ReceiptCard
                top={
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[16px] font-semibold">Veyra WhatsApp Bot Number</h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              baileysInfo.status === 'connected'
                                ? 'bg-[#146C43]/12 text-[#146C43]'
                                : 'bg-[#9A6700]/12 text-[#9A6700]'
                            }`}
                          >
                            {baileysInfo.status === 'connected'
                              ? 'Connected'
                              : baileysInfo.status === 'qr_ready'
                                ? 'Scan QR to Link'
                                : baileysInfo.status}
                          </span>
                        </div>
                        <p className="text-[12.5px] text-[#5C615B] mt-0.5">
                          {baileysInfo.status === 'connected'
                            ? 'Message this number from your Owner WhatsApp Number to control your workspace, or let Veyra message your debtors from it.'
                            : baileysCanManage
                              ? 'Open WhatsApp on your spare phone -> Linked Devices -> Link a Device -> scan this QR code.'
                              : 'Veyra WhatsApp agent is reconnecting. Please check back in a moment.'}
                        </p>
                      </div>
                      {baileysCanManage && (
                        <button
                          type="button"
                          disabled={baileysResetting}
                          onClick={async () => {
                            setBaileysResetting(true);
                            try {
                              const res = await apiRequest<{
                                baileys: {
                                  status: string;
                                  connectedPhone: string | null;
                                  qrDataUrl: string | null;
                                  lastError: string | null;
                                };
                              }>('/api/v1/webhooks/whatsapp/baileys/reset', { method: 'POST' });
                              setBaileysInfo(res.baileys);
                              setNotice({ kind: 'ok', text: 'Fresh WhatsApp QR code requested.' });
                            } catch (err) {
                              setNotice({
                                kind: 'err',
                                text: err instanceof Error ? err.message : 'Reset failed',
                              });
                            } finally {
                              setBaileysResetting(false);
                            }
                          }}
                          className="rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] px-3.5 py-1.5 text-[12px] font-medium text-[#0A0B0A] shrink-0 disabled:opacity-50"
                        >
                          {baileysResetting ? 'Resetting...' : 'Relink'}
                        </button>
                      )}
                    </div>

                    {baileysInfo.status === 'connected' && baileysInfo.connectedPhone ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center gap-2 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10 px-3.5 py-2 font-mono-tabular text-[13.5px] text-[#0A0B0A]">
                          <span>+{baileysInfo.connectedPhone}</span>
                        </div>
                        <a
                          href={`https://wa.me/${baileysInfo.connectedPhone}?text=${encodeURIComponent('Hi Veyra, show my business summary')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0B0A] text-[#D7FF32] px-4 py-2 text-[12px] font-semibold hover:bg-[#1E221D] transition-colors"
                        >
                          Open Veyra on WhatsApp
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    ) : baileysCanManage && baileysInfo.qrDataUrl ? (
                      <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
                        <div className="p-3 rounded-2xl bg-white border border-[#0A0B0A]/12 shadow-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={baileysInfo.qrDataUrl}
                            alt="WhatsApp Linked Device QR Code"
                            width={220}
                            height={220}
                            className="rounded-lg"
                          />
                        </div>
                        <div className="space-y-2 text-[13px] text-[#5C615B]">
                          <div className="font-semibold text-[#0A0B0A]">How to link in 10 seconds:</div>
                          <div>1. Open WhatsApp on your spare phone.</div>
                          <div>2. Tap Settings (or ⋮ menu) → Linked Devices → Link a Device.</div>
                          <div>3. Point your camera at this QR code.</div>
                          <div className="text-[11.5px] font-mono-tabular text-[#7B807A] pt-1">
                            Refreshes automatically every 4 seconds · Session persists in PostgreSQL
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[13px] text-[#5C615B]">
                        Generating WhatsApp QR code... {baileysInfo.lastError ? `(${baileysInfo.lastError})` : ''}
                      </div>
                    )}
                  </div>
                }
                bottom={undefined}
              />
            )}

            {/* Owner WhatsApp Number (Collapsible once saved) */}
            <form onSubmit={handleSaveOwnerPhone}>
              <ReceiptCard
                top={
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[16px] font-semibold">Owner WhatsApp Number</h2>
                          {ownerPhone && !editingOwnerPhone && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#146C43]/12 text-[#146C43] text-[11px] font-semibold">
                              Saved
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-[#5C615B] mt-0.5">
                          {editingOwnerPhone
                            ? 'Messages sent from this WhatsApp number control your active business workspace directly, while debtor numbers route to your Collections feed.'
                            : 'Owner commands from this WhatsApp number route directly to your Veyra agent.'}
                        </p>
                      </div>
                      {ownerPhone && (
                        <button
                          type="button"
                          onClick={() => setEditingOwnerPhone((v) => !v)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] px-3.5 py-1.5 text-[12px] font-medium text-[#0A0B0A] transition-colors shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {editingOwnerPhone ? 'Cancel' : 'Edit'}
                        </button>
                      )}
                    </div>

                    {editingOwnerPhone ? (
                      <div className="flex flex-col sm:flex-row gap-3 pt-1">
                        <input
                          type="tel"
                          value={ownerPhone}
                          onChange={(e) => setOwnerPhone(e.target.value)}
                          placeholder="e.g. 2348012345678 or 08012345678"
                          className="flex-1 min-w-0 rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2.5 text-[13.5px] font-mono-tabular"
                        />
                        <button
                          type="submit"
                          disabled={ownerPhoneSaving || !ownerPhone.trim()}
                          className="rounded-full bg-[#0A0B0A] text-[#D7FF32] px-5 py-2.5 text-[13px] font-semibold disabled:opacity-50 shrink-0"
                        >
                          {ownerPhoneSaving ? 'Saving...' : 'Save Owner Number'}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center gap-2 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10 px-3.5 py-2 font-mono-tabular text-[13.5px] text-[#0A0B0A]">
                          <span>+{ownerPhone}</span>
                        </div>
                        {(() => {
                          const botDigits = (
                            baileysInfo?.connectedPhone ||
                            process.env.NEXT_PUBLIC_WHATSAPP_BOT_NUMBER ||
                            ''
                          ).replace(/\D/g, '');
                          if (!botDigits) return null;
                          return (
                            <a
                              href={`https://wa.me/${botDigits}?text=${encodeURIComponent('Hi Veyra, show my business summary')}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0B0A] text-[#D7FF32] px-4 py-2 text-[12px] font-semibold hover:bg-[#1E221D] transition-colors"
                            >
                              Open Veyra on WhatsApp
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                }
                bottom={
                  editingOwnerPhone ? (
                    <span className="text-[12px] text-[#5C615B]">
                      Stored in normalized international format (E.164 digits) for reliable WhatsApp
                      owner routing.
                    </span>
                  ) : undefined
                }
              />
            </form>

            {/* Editable Collection & Treasury Policy Guardrails (Collapsible once saved) */}
            <form onSubmit={handleSavePolicies}>
              <ReceiptCard
                top={
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[16px] font-semibold">
                            Collection & Treasury Policy Guardrails
                          </h2>
                          {!editingPolicies && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#146C43]/12 text-[#146C43] text-[11px] font-semibold">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-[#5C615B] mt-0.5">
                          Veyra enforces these exact rules before messaging any debtor or converting
                          collected funds
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingPolicies((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] px-3.5 py-1.5 text-[12px] font-medium text-[#0A0B0A] transition-colors shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {editingPolicies ? 'Cancel' : 'Edit'}
                      </button>
                    </div>

                    {editingPolicies ? (
                      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[13px] pt-1">
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Max reminders per invoice</span>
                          <input
                            type="number"
                            min={1}
                            max={15}
                            value={polMaxReminders}
                            onChange={(e) => setPolMaxReminders(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Min hours between reminders</span>
                          <input
                            type="number"
                            min={1}
                            max={336}
                            value={polCooldownHrs}
                            onChange={(e) => setPolCooldownHrs(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Max autonomous extension (days)</span>
                          <input
                            type="number"
                            min={0}
                            max={60}
                            value={polMaxExtDays}
                            onChange={(e) => setPolMaxExtDays(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Quiet hours start (0–23h)</span>
                          <input
                            type="number"
                            min={0}
                            max={23}
                            value={polQuietStart}
                            onChange={(e) => setPolQuietStart(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Quiet hours end (0–23h)</span>
                          <input
                            type="number"
                            min={0}
                            max={23}
                            value={polQuietEnd}
                            onChange={(e) => setPolQuietEnd(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <div className="space-y-2.5 pt-1">
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={polAllowInstalments}
                              onChange={(e) => setPolAllowInstalments(e.target.checked)}
                              className="w-4 h-4 accent-[#0A0B0A]"
                            />
                            <span className="text-[#0A0B0A]">Allow partial instalment plans</span>
                          </label>
                          <label className="flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={polAutoConvert}
                              onChange={(e) => setPolAutoConvert(e.target.checked)}
                              className="w-4 h-4 accent-[#0A0B0A]"
                            />
                            <span className="text-[#0A0B0A]">Auto-convert USD₮ → cNGN on settle</span>
                          </label>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 text-[12px] font-mono-tabular">
                        <span className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10">
                          Max {polMaxReminders} reminders · {polCooldownHrs}h gap
                        </span>
                        <span className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10">
                          Extension up to {polMaxExtDays}d
                        </span>
                        <span className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10">
                          Quiet {String(polQuietStart).padStart(2, '0')}:00–
                          {String(polQuietEnd).padStart(2, '0')}:00
                        </span>
                        <span className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10">
                          Instalments: {polAllowInstalments ? 'On' : 'Off'}
                        </span>
                        <span className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10">
                          Auto-convert: {polAutoConvert ? 'On' : 'Off'}
                        </span>
                      </div>
                    )}
                  </div>
                }
                bottom={
                  editingPolicies ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12.5px] text-[#5C615B]">
                        Discounts & disputes always require explicit owner approval
                      </span>
                      <button
                        type="submit"
                        disabled={polSaving}
                        className="rounded-full bg-[#0A0B0A] text-[#D7FF32] px-5 py-2 text-[13px] font-semibold disabled:opacity-50"
                      >
                        {polSaving ? 'Saving...' : 'Save Policy Version'}
                      </button>
                    </div>
                  ) : undefined
                }
              />
            </form>

            {/* Configurable Daily Payout Caps (Collapsible once saved) */}
            <form onSubmit={handleSavePayoutCaps}>
              <ReceiptCard
                top={
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-[16px] font-semibold">Daily Payout Caps</h2>
                          {!editingPayoutCaps && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#146C43]/12 text-[#146C43] text-[11px] font-semibold">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[12.5px] text-[#5C615B] mt-0.5">
                          Control how much cNGN, USD₮, or CELO can leave your wallet per 24h window.
                          Leave blank to allow up to your on-chain Altana session ceiling.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingPayoutCaps((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#0A0B0A]/14 bg-[#F5F4EE]/70 hover:border-[#0A0B0A] px-3.5 py-1.5 text-[12px] font-medium text-[#0A0B0A] transition-colors shrink-0"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {editingPayoutCaps ? 'Cancel' : 'Edit'}
                      </button>
                    </div>

                    {editingPayoutCaps ? (
                      <div className="grid sm:grid-cols-3 gap-4 text-[13px] pt-1">
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Max cNGN / day</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="Full session cap"
                            value={capCngn}
                            onChange={(e) => setCapCngn(e.target.value)}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Max USD₮ / day</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="Full session cap"
                            value={capUsdt}
                            onChange={(e) => setCapUsdt(e.target.value)}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-[#5C615B]">Max CELO / day</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="Full session cap"
                            value={capCelo}
                            onChange={(e) => setCapCelo(e.target.value)}
                            className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/45 px-3.5 py-2 font-mono-tabular"
                          />
                        </label>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 text-[12px] font-mono-tabular">
                        {(['cNGN', 'USDT', 'CELO'] as const).map((sym) => {
                          const decimals = sym === 'CELO' ? 18 : 6;
                          const maxFrac = sym === 'cNGN' ? 0 : 2;
                          const customVal =
                            sym === 'cNGN' ? capCngn : sym === 'USDT' ? capUsdt : capCelo;
                          const sessionCap = getActiveSessionCapRaw(sym, treasury, permissions);
                          const sessionStr = sessionCap
                            ? Number(
                                floorRawUnitsToInput(sessionCap.capRaw, decimals, maxFrac),
                              ).toLocaleString()
                            : 'No session';
                          const display = customVal
                            ? `${Number(customVal).toLocaleString()} ${sym}/day (policy)`
                            : `${sessionStr} ${sym}/day (on-chain ceiling)`;
                          return (
                            <span
                              key={sym}
                              className="px-3 py-1.5 rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10"
                            >
                              {display}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                }
                bottom={
                  editingPayoutCaps ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[12px] text-[#5C615B]">
                        Enforced immediately with zero gas · Hard ceiling set by your active Altana
                        session key
                      </span>
                      <button
                        type="submit"
                        disabled={capsSaving}
                        className="rounded-full bg-[#0A0B0A] text-[#D7FF32] px-5 py-2 text-[13px] font-semibold disabled:opacity-50"
                      >
                        {capsSaving ? 'Saving...' : 'Save Payout Caps'}
                      </button>
                    </div>
                  ) : undefined
                }
              />
            </form>

            <div className="grid md:grid-cols-2 gap-6">
              <ReceiptCard
                top={
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 font-semibold text-[16px]">
                      <ShieldCheck className="w-4 h-4 text-[#146C43]" />
                      Verified Operator Identity (#10237)
                    </div>
                    <p className="text-[13.5px] text-[#5C615B] leading-relaxed">
                      Every workspace operates under Veyra&apos;s canonical on-chain Celo operator
                      identity (ERC-8004 #10237) with automatic ERC-8021 attribution
                      (<span className="font-mono-tabular text-[#0A0B0A]">celo_c871b50d856a</span>),
                      while keeping your own isolated Altana smart wallet. Identity proves
                      provenance and never grants spending authority without your scoped session.
                    </p>
                  </div>
                }
                bottom={
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className="font-mono-tabular text-[#5C615B]">
                      ERC-8004 #10237 · ERC-8021 celo_c871b50d856a
                    </span>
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

      {/* Confirm Off-Chain Payment Modal */}
      {offchainTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm off-chain payment"
          onClick={() => !offchainBusy && setOffchainTarget(null)}
          className="fixed inset-0 z-50 bg-[#0A0B0A]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleConfirmOffChainSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md"
          >
            <ReceiptCard
              top={
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#146C43] font-semibold">
                        Owner Confirmation Required
                      </span>
                      <h3 className="mt-0.5 text-[18px] font-semibold text-[#0A0B0A]">
                        Confirm Off-Chain Payment
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={offchainBusy}
                      onClick={() => setOffchainTarget(null)}
                      aria-label="Close modal"
                      className="w-8 h-8 rounded-full border border-[#0A0B0A]/12 flex items-center justify-center text-[#5C615B] hover:border-[#0A0B0A] hover:text-[#0A0B0A]"
                    >
                      ×
                    </button>
                  </div>

                  <div className="rounded-xl bg-[#F5F4EE] border border-[#0A0B0A]/10 px-4 py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold text-[#0A0B0A]">
                        {offchainTarget.debtor_name}
                      </div>
                      <div className="text-[12px] text-[#5C615B]">
                        Due {String(offchainTarget.due_date).slice(0, 10)}
                      </div>
                    </div>
                    <div className="font-mono-tabular text-[18px] font-semibold text-[#0A0B0A]">
                      {formatMinor(
                        offchainTarget.outstanding_amount_minor,
                        offchainTarget.denomination,
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[#5C615B]">Payment method</span>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          ['bank_transfer', 'Bank'],
                          ['cash', 'Cash'],
                          ['pos', 'POS'],
                          ['other', 'Other'],
                        ] as const
                      ).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setOffchainMethod(val)}
                          className={`rounded-xl py-2 text-[12px] font-medium border transition-colors ${
                            offchainMethod === val
                              ? 'bg-[#0A0B0A] text-[#D7FF32] border-[#0A0B0A]'
                              : 'bg-[#F5F4EE]/60 text-[#0A0B0A] border-[#0A0B0A]/14 hover:border-[#0A0B0A]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-[12px] font-medium text-[#5C615B]">
                      Bank reference / receipt note (optional)
                    </span>
                    <input
                      value={offchainRef}
                      onChange={(e) => setOffchainRef(e.target.value)}
                      placeholder="e.g. GTBank transfer ref or cash received in store"
                      className="w-full rounded-xl border border-[#0A0B0A]/14 bg-[#F5F4EE]/55 px-3.5 py-2.5 text-[13px]"
                    />
                  </label>

                  <label className="flex items-center gap-2.5 text-[12.5px] text-[#0A0B0A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={offchainNotify}
                      onChange={(e) => setOffchainNotify(e.target.checked)}
                      className="w-4 h-4 accent-[#0A0B0A]"
                    />
                    <span>Send payment confirmation to customer on WhatsApp</span>
                  </label>

                  <p className="text-[11.5px] font-mono-tabular text-[#5C615B] leading-relaxed">
                    Clears invoice, expires open Celo pay links, and stops reminders. On-chain Celo
                    treasury balance stays untouched (0 drift).
                  </p>
                </div>
              }
              bottom={
                <div className="flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={offchainBusy}
                    onClick={() => setOffchainTarget(null)}
                    className="rounded-full border border-[#0A0B0A]/16 px-4 py-2 text-[13px] font-medium text-[#0A0B0A] hover:border-[#0A0B0A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={offchainBusy}
                    className="rounded-full bg-[#0A0B0A] text-[#D7FF32] px-5 py-2 text-[13px] font-semibold disabled:opacity-50"
                  >
                    {offchainBusy ? 'Confirming...' : 'Confirm Paid Off-Chain'}
                  </button>
                </div>
              }
            />
          </form>
        </div>
      )}

      {/* Auto-Dismissing Floating Toast */}
      {notice && (
        <div
          role="status"
          onClick={() => setNotice(null)}
          className={`fixed bottom-5 left-5 right-20 sm:right-auto sm:max-w-md z-50 cursor-pointer rounded-2xl px-4 py-3 text-[13px] font-medium shadow-[0_18px_42px_-12px_rgba(10,11,10,0.4)] border flex items-center gap-2.5 transition-all ${
            notice.kind === 'ok'
              ? 'bg-[#0A0B0A] text-[#F5F4EE] border-[#D7FF32]/40'
              : 'bg-[#B42318] text-white border-[#B42318]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              notice.kind === 'ok' ? 'bg-[#D7FF32]' : 'bg-white'
            }`}
          />
          <span className="leading-snug">{notice.text}</span>
        </div>
      )}

      {/* Compact Sticky Veyra Logo Chat FAB */}
      <Link
        href="/dashboard/chat"
        aria-label="Open Veyra Chat"
        title="Chat with Veyra"
        onMouseEnter={() => setFabHover(true)}
        onMouseLeave={() => setFabHover(false)}
        className="fixed bottom-5 right-5 z-40 group flex items-center justify-center w-12 h-12 rounded-2xl bg-[#D7FF32] border border-[#0A0B0A]/25 shadow-[0_14px_30px_-10px_rgba(10,11,10,0.4)] hover:scale-105 hover:border-[#0A0B0A] transition-all duration-300"
      >
        <span className={fabHover ? 'scale-105 transition-transform' : 'transition-transform'}>
          <VeyraLogo showWordmark={false} size="sm" />
        </span>
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-[#0A0B0A] border-2 border-[#D7FF32]"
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
