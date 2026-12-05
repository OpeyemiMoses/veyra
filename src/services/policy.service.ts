import { query } from '../db/pool.js';
import type { SupportedTokenSymbol } from '../config/assets.js';
import { recordAuditEvent } from './audit.service.js';

export type PolicyType = 'collection' | 'arrangement' | 'treasury_conversion' | 'communication';

export interface CollectionPolicyConfig {
  enabled: boolean;
  maxRemindersPerReceivable: number;
  minHoursBetweenReminders: number;
  maxCampaignDays: number;
  pauseOnDispute: boolean;
}

export interface ArrangementPolicyConfig {
  allowAutonomousExtensions: boolean;
  maxExtensionDays: number;
  allowAutonomousInstalments: boolean;
  maxInstalments: number;
  minFirstInstalmentPercent: number;
  allowAutonomousDiscounts: boolean; // MUST default false
}

export interface TreasuryConversionPolicyConfig {
  enabled: boolean;
  autoConvertOnCollection: boolean;
  allowedPairs: Array<{ from: SupportedTokenSymbol; to: SupportedTokenSymbol }>;
  maxSingleConversionMinor: number; // e.g., max USD cents or NGN kobo equivalent per tx
  maxSlippageBps: number;
  maxFeeBps: number;
  maxQuoteAgeSeconds: number;
  requireApprovalAboveMinor: number;
  dailyPayoutCaps?: {
    cNGN?: number;
    USDT?: number;
    CELO?: number;
  };
}

export interface CommunicationPolicyConfig {
  allowedChannels: Array<'whatsapp' | 'email' | 'sms'>;
  requireConsent: boolean;
  quietHoursStartHour: number; // 0-23 local timezone
  quietHoursEndHour: number; // 0-23 local timezone
}

export const DEFAULT_POLICIES: Record<PolicyType, Record<string, unknown>> = {
  collection: {
    enabled: true,
    maxRemindersPerReceivable: 5,
    minHoursBetweenReminders: 48,
    maxCampaignDays: 60,
    pauseOnDispute: true,
  } satisfies CollectionPolicyConfig,
  arrangement: {
    allowAutonomousExtensions: true,
    maxExtensionDays: 14,
    allowAutonomousInstalments: true,
    maxInstalments: 3,
    minFirstInstalmentPercent: 30,
    allowAutonomousDiscounts: false,
  } satisfies ArrangementPolicyConfig,
  treasury_conversion: {
    enabled: false, // Owner must explicitly opt-in and grant session permissions
    autoConvertOnCollection: false,
    allowedPairs: [
      { from: 'cNGN', to: 'USDT' },
      { from: 'USDT', to: 'cNGN' },
    ],
    maxSingleConversionMinor: 500_000_000, // 5,000,000.00 in minor units
    maxSlippageBps: 150, // 1.5%
    maxFeeBps: 50, // 0.5%
    maxQuoteAgeSeconds: 55,
    requireApprovalAboveMinor: 100_000_000, // 1,000,000.00 minor units
  } satisfies TreasuryConversionPolicyConfig,
  communication: {
    allowedChannels: ['whatsapp'],
    requireConsent: true,
    quietHoursStartHour: 21,
    quietHoursEndHour: 8,
  } satisfies CommunicationPolicyConfig,
};

export interface PolicyDecision {
  decision: 'allowed' | 'requires_approval' | 'denied';
  reasonCode: string;
  explanation: string;
  policyVersion: number;
  limitsChecked: Record<string, unknown>;
}

export async function getActivePolicy<T = Record<string, unknown>>(
  businessId: string,
  policyType: PolicyType,
): Promise<{ id: string; version: number; config: T }> {
  const res = await query<{ id: string; version: number; configuration_json: T }>(
    `SELECT id, version, configuration_json
     FROM business_policies
     WHERE business_id = $1 AND policy_type = $2 AND status = 'active'
     ORDER BY version DESC
     LIMIT 1`,
    [businessId, policyType],
  );
  if (!res.rows[0]) {
    return {
      id: 'default',
      version: 0,
      config: DEFAULT_POLICIES[policyType] as T,
    };
  }
  return {
    id: res.rows[0].id,
    version: res.rows[0].version,
    config: res.rows[0].configuration_json,
  };
}

export async function listBusinessPolicies(businessId: string) {
  const res = await query(
    `SELECT id, business_id, policy_type, version, configuration_json, status, created_by, created_at
     FROM business_policies
     WHERE business_id = $1 AND status = 'active'
     ORDER BY policy_type ASC`,
    [businessId],
  );
  return res.rows;
}

export async function updateBusinessPolicy(params: {
  businessId: string;
  policyType: PolicyType;
  configuration: Record<string, unknown>;
  actorUserId: string;
}) {
  const current = await getActivePolicy(params.businessId, params.policyType);
  const nextVersion = current.version + 1;

  await query(
    `UPDATE business_policies
     SET status = 'superseded'
     WHERE business_id = $1 AND policy_type = $2 AND status = 'active'`,
    [params.businessId, params.policyType],
  );

  const merged = { ...(current.config as Record<string, unknown>), ...params.configuration };

  const res = await query(
    `INSERT INTO business_policies (business_id, policy_type, version, configuration_json, status, created_by)
     VALUES ($1, $2, $3, $4, 'active', $5)
     RETURNING *`,
    [params.businessId, params.policyType, nextVersion, JSON.stringify(merged), params.actorUserId],
  );

  await recordAuditEvent({
    businessId: params.businessId,
    actorType: 'owner',
    actorId: params.actorUserId,
    eventType: 'policy.updated',
    entityType: 'business_policy',
    entityId: res.rows[0]!.id,
    reason: `Updated ${params.policyType} policy to version ${nextVersion}`,
    policyVersion: nextVersion,
    metadata: { policyType: params.policyType },
  });

  return res.rows[0]!;
}

/**
 * Pure deterministic evaluator for outbound collection messaging.
 */
export function evaluateCollectionMessagePolicy(input: {
  businessAgentPaused: boolean;
  receivableStatus: string;
  debtorConsentStatus: string;
  channel: 'whatsapp' | 'email' | 'sms';
  remindersSentCount: number;
  hoursSinceLastReminder: number | null;
  localHour: number;
  collectionPolicy: { version: number; config: CollectionPolicyConfig };
  communicationPolicy: { version: number; config: CommunicationPolicyConfig };
}): PolicyDecision {
  const { collectionPolicy, communicationPolicy } = input;
  const limitsChecked = {
    remindersSentCount: input.remindersSentCount,
    maxReminders: collectionPolicy.config.maxRemindersPerReceivable,
    hoursSinceLastReminder: input.hoursSinceLastReminder,
    minHoursBetweenReminders: collectionPolicy.config.minHoursBetweenReminders,
    channel: input.channel,
    localHour: input.localHour,
  };

  if (input.businessAgentPaused) {
    return {
      decision: 'denied',
      reasonCode: 'AGENT_PAUSED',
      explanation: 'Automated collection is paused by the business owner.',
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }
  if (!collectionPolicy.config.enabled) {
    return {
      decision: 'denied',
      reasonCode: 'COLLECTION_POLICY_DISABLED',
      explanation: 'Automated collection is disabled in business policy.',
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }
  if (input.receivableStatus === 'disputed' && collectionPolicy.config.pauseOnDispute) {
    return {
      decision: 'denied',
      reasonCode: 'RECEIVABLE_DISPUTED',
      explanation: 'Automated collection is paused because this receivable is disputed.',
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }
  if (['paid', 'cancelled', 'draft'].includes(input.receivableStatus)) {
    return {
      decision: 'denied',
      reasonCode: 'RECEIVABLE_NOT_COLLECTIBLE',
      explanation: `Receivable in status "${input.receivableStatus}" is not eligible for reminders.`,
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }
  if (input.debtorConsentStatus === 'opted_out') {
    return {
      decision: 'denied',
      reasonCode: 'DEBTOR_OPTED_OUT',
      explanation: 'Debtor has opted out of automated communications.',
      policyVersion: communicationPolicy.version,
      limitsChecked,
    };
  }
  if (communicationPolicy.config.requireConsent && input.debtorConsentStatus !== 'granted') {
    return {
      decision: 'denied',
      reasonCode: 'MISSING_COMMUNICATION_CONSENT',
      explanation: 'Debtor communication consent has not been granted.',
      policyVersion: communicationPolicy.version,
      limitsChecked,
    };
  }
  if (!communicationPolicy.config.allowedChannels.includes(input.channel)) {
    return {
      decision: 'denied',
      reasonCode: 'CHANNEL_NOT_ALLOWED',
      explanation: `Channel "${input.channel}" is not enabled in communication policy.`,
      policyVersion: communicationPolicy.version,
      limitsChecked,
    };
  }
  if (input.remindersSentCount >= collectionPolicy.config.maxRemindersPerReceivable) {
    return {
      decision: 'requires_approval',
      reasonCode: 'MAX_REMINDERS_REACHED',
      explanation: `Maximum reminder limit (${collectionPolicy.config.maxRemindersPerReceivable}) reached; escalate to owner.`,
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }
  if (
    input.hoursSinceLastReminder !== null &&
    input.hoursSinceLastReminder < collectionPolicy.config.minHoursBetweenReminders
  ) {
    return {
      decision: 'denied',
      reasonCode: 'MIN_INTERVAL_NOT_MET',
      explanation: `Minimum interval (${collectionPolicy.config.minHoursBetweenReminders}h) between reminders has not elapsed.`,
      policyVersion: collectionPolicy.version,
      limitsChecked,
    };
  }

  const start = communicationPolicy.config.quietHoursStartHour;
  const end = communicationPolicy.config.quietHoursEndHour;
  const inQuietHours =
    start > end
      ? input.localHour >= start || input.localHour < end
      : input.localHour >= start && input.localHour < end;

  if (inQuietHours) {
    return {
      decision: 'denied',
      reasonCode: 'QUIET_HOURS',
      explanation: `Current business local hour (${input.localHour}:00) is within quiet hours (${start}:00–${end}:00).`,
      policyVersion: communicationPolicy.version,
      limitsChecked,
    };
  }

  return {
    decision: 'allowed',
    reasonCode: 'COLLECTION_ALLOWED',
    explanation: 'All collection and communication policy checks passed.',
    policyVersion: collectionPolicy.version,
    limitsChecked,
  };
}

/**
 * Pure deterministic evaluator for debtor payment arrangements (extensions, instalments, discounts).
 */
export function evaluateArrangementPolicy(input: {
  requestType: 'extension' | 'instalment_plan' | 'discount' | 'debt_forgiveness';
  extensionDays?: number;
  instalmentCount?: number;
  firstInstalmentPercent?: number;
  arrangementPolicy: { version: number; config: ArrangementPolicyConfig };
}): PolicyDecision {
  const { config, version } = input.arrangementPolicy;
  const limitsChecked = {
    requestType: input.requestType,
    extensionDays: input.extensionDays,
    maxExtensionDays: config.maxExtensionDays,
    instalmentCount: input.instalmentCount,
    maxInstalments: config.maxInstalments,
    firstInstalmentPercent: input.firstInstalmentPercent,
    minFirstInstalmentPercent: config.minFirstInstalmentPercent,
  };

  if (input.requestType === 'discount' || input.requestType === 'debt_forgiveness') {
    return {
      decision: 'requires_approval',
      reasonCode: 'OWNER_APPROVAL_REQUIRED_FOR_REDUCTION',
      explanation: 'Discounts, debt reductions, and debt forgiveness always require explicit owner approval.',
      policyVersion: version,
      limitsChecked,
    };
  }

  if (input.requestType === 'extension') {
    if (!config.allowAutonomousExtensions) {
      return {
        decision: 'requires_approval',
        reasonCode: 'AUTONOMOUS_EXTENSIONS_DISABLED',
        explanation: 'Business policy requires owner approval for due-date extensions.',
        policyVersion: version,
        limitsChecked,
      };
    }
    if ((input.extensionDays ?? 0) > config.maxExtensionDays) {
      return {
        decision: 'requires_approval',
        reasonCode: 'EXTENSION_EXCEEDS_POLICY_LIMIT',
        explanation: `Requested extension (${input.extensionDays}d) exceeds policy max (${config.maxExtensionDays}d).`,
        policyVersion: version,
        limitsChecked,
      };
    }
    return {
      decision: 'allowed',
      reasonCode: 'EXTENSION_WITHIN_POLICY',
      explanation: `Extension of ${input.extensionDays} days is within owner-approved limit (${config.maxExtensionDays} days).`,
      policyVersion: version,
      limitsChecked,
    };
  }

  // instalment_plan
  if (!config.allowAutonomousInstalments) {
    return {
      decision: 'requires_approval',
      reasonCode: 'AUTONOMOUS_INSTALMENTS_DISABLED',
      explanation: 'Business policy requires owner approval for instalment plans.',
      policyVersion: version,
      limitsChecked,
    };
  }
  if (
    (input.instalmentCount ?? 0) > config.maxInstalments ||
    (input.firstInstalmentPercent ?? 0) < config.minFirstInstalmentPercent
  ) {
    return {
      decision: 'requires_approval',
      reasonCode: 'INSTALMENT_OUTSIDE_POLICY',
      explanation: `Instalment plan exceeds policy limits (max ${config.maxInstalments} instalments, min ${config.minFirstInstalmentPercent}% upfront).`,
      policyVersion: version,
      limitsChecked,
    };
  }
  return {
    decision: 'allowed',
    reasonCode: 'INSTALMENT_WITHIN_POLICY',
    explanation: 'Instalment arrangement is within owner-approved limits.',
    policyVersion: version,
    limitsChecked,
  };
}

/**
 * Pure deterministic evaluator for Textile FX v2 treasury conversions.
 */
export function evaluateConversionPolicy(input: {
  businessAgentPaused: boolean;
  businessTreasuryPaused: boolean;
  globalKillSwitchEnabled: boolean;
  sourceAsset: SupportedTokenSymbol;
  destinationAsset: SupportedTokenSymbol;
  amountMinorEquivalent: number;
  feeBps?: number;
  quoteExpiresAtMs?: number;
  nowMs?: number;
  policy: { version: number; config: TreasuryConversionPolicyConfig };
}): PolicyDecision {
  const { config, version } = input.policy;
  const nowMs = input.nowMs ?? Date.now();
  const limitsChecked = {
    sourceAsset: input.sourceAsset,
    destinationAsset: input.destinationAsset,
    amountMinorEquivalent: input.amountMinorEquivalent,
    maxSingleConversionMinor: config.maxSingleConversionMinor,
    requireApprovalAboveMinor: config.requireApprovalAboveMinor,
    feeBps: input.feeBps,
    maxFeeBps: config.maxFeeBps,
  };

  if (!input.globalKillSwitchEnabled) {
    return {
      decision: 'denied',
      reasonCode: 'GLOBAL_CONVERSION_KILL_SWITCH',
      explanation: 'Treasury conversions are globally disabled by operational kill switch.',
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.businessAgentPaused || input.businessTreasuryPaused) {
    return {
      decision: 'denied',
      reasonCode: 'BUSINESS_TREASURY_PAUSED',
      explanation: 'Treasury conversions are paused for this business.',
      policyVersion: version,
      limitsChecked,
    };
  }
  if (!config.enabled) {
    return {
      decision: 'denied',
      reasonCode: 'CONVERSION_POLICY_DISABLED',
      explanation: 'Automated treasury conversion is disabled in this business policy.',
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.sourceAsset === input.destinationAsset) {
    return {
      decision: 'denied',
      reasonCode: 'SAME_ASSET_NO_CONVERSION',
      explanation: 'Source and destination assets are identical; no conversion required.',
      policyVersion: version,
      limitsChecked,
    };
  }
  const pairAllowed = config.allowedPairs.some(
    (p) => p.from === input.sourceAsset && p.to === input.destinationAsset,
  );
  if (!pairAllowed) {
    return {
      decision: 'denied',
      reasonCode: 'PAIR_NOT_ALLOWED',
      explanation: `Conversion pair ${input.sourceAsset} -> ${input.destinationAsset} is not approved in treasury policy.`,
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.quoteExpiresAtMs !== undefined && input.quoteExpiresAtMs <= nowMs) {
    return {
      decision: 'denied',
      reasonCode: 'QUOTE_EXPIRED',
      explanation: 'Firm quote has expired and cannot be executed.',
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.feeBps !== undefined && input.feeBps > config.maxFeeBps) {
    return {
      decision: 'denied',
      reasonCode: 'FEE_EXCEEDS_LIMIT',
      explanation: `Quote fee (${input.feeBps} bps) exceeds policy maximum (${config.maxFeeBps} bps).`,
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.amountMinorEquivalent > config.maxSingleConversionMinor) {
    return {
      decision: 'denied',
      reasonCode: 'EXCEEDS_MAX_SINGLE_CONVERSION',
      explanation: `Conversion size exceeds single-transaction cap (${config.maxSingleConversionMinor} minor units).`,
      policyVersion: version,
      limitsChecked,
    };
  }
  if (input.amountMinorEquivalent > config.requireApprovalAboveMinor) {
    return {
      decision: 'requires_approval',
      reasonCode: 'REQUIRES_OWNER_APPROVAL_THRESHOLD',
      explanation: `Conversion exceeds autonomous threshold (${config.requireApprovalAboveMinor} minor units) and requires owner approval.`,
      policyVersion: version,
      limitsChecked,
    };
  }

  return {
    decision: 'allowed',
    reasonCode: 'CONVERSION_ALLOWED',
    explanation: 'Treasury conversion satisfies all deterministic business policy limits.',
    policyVersion: version,
    limitsChecked,
  };
}
