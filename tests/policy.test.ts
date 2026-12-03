import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICIES,
  evaluateArrangementPolicy,
  evaluateCollectionMessagePolicy,
  evaluateConversionPolicy,
  type ArrangementPolicyConfig,
  type CollectionPolicyConfig,
  type CommunicationPolicyConfig,
  type TreasuryConversionPolicyConfig,
} from '../src/services/policy.service.js';

describe('Deterministic Policy Engine', () => {
  const collectionPolicy = { version: 1, config: DEFAULT_POLICIES.collection as CollectionPolicyConfig };
  const communicationPolicy = {
    version: 1,
    config: DEFAULT_POLICIES.communication as CommunicationPolicyConfig,
  };
  const arrangementPolicy = {
    version: 1,
    config: DEFAULT_POLICIES.arrangement as ArrangementPolicyConfig,
  };

  it('blocks reminders on disputed receivables, opted-out debtors, and quiet hours', () => {
    const disputed = evaluateCollectionMessagePolicy({
      businessAgentPaused: false,
      receivableStatus: 'disputed',
      debtorConsentStatus: 'granted',
      channel: 'whatsapp',
      remindersSentCount: 0,
      hoursSinceLastReminder: null,
      localHour: 11,
      collectionPolicy,
      communicationPolicy,
    });
    expect(disputed.decision).toBe('denied');
    expect(disputed.reasonCode).toBe('RECEIVABLE_DISPUTED');

    const optedOut = evaluateCollectionMessagePolicy({
      businessAgentPaused: false,
      receivableStatus: 'overdue',
      debtorConsentStatus: 'opted_out',
      channel: 'whatsapp',
      remindersSentCount: 0,
      hoursSinceLastReminder: null,
      localHour: 11,
      collectionPolicy,
      communicationPolicy,
    });
    expect(optedOut.decision).toBe('denied');
    expect(optedOut.reasonCode).toBe('DEBTOR_OPTED_OUT');

    const quiet = evaluateCollectionMessagePolicy({
      businessAgentPaused: false,
      receivableStatus: 'overdue',
      debtorConsentStatus: 'granted',
      channel: 'whatsapp',
      remindersSentCount: 0,
      hoursSinceLastReminder: null,
      localHour: 22,
      collectionPolicy,
      communicationPolicy,
    });
    expect(quiet.decision).toBe('denied');
    expect(quiet.reasonCode).toBe('QUIET_HOURS');
  });

  it('requires owner approval for discounts and extensions beyond policy limit', () => {
    const discount = evaluateArrangementPolicy({
      requestType: 'discount',
      arrangementPolicy,
    });
    expect(discount.decision).toBe('requires_approval');

    const longExt = evaluateArrangementPolicy({
      requestType: 'extension',
      extensionDays: 30,
      arrangementPolicy,
    });
    expect(longExt.decision).toBe('requires_approval');

    const okExt = evaluateArrangementPolicy({
      requestType: 'extension',
      extensionDays: 7,
      arrangementPolicy,
    });
    expect(okExt.decision).toBe('allowed');
  });

  it('rejects expired quotes and disabled conversion policies deterministically', () => {
    const disabledPolicy = {
      version: 1,
      config: DEFAULT_POLICIES.treasury_conversion as TreasuryConversionPolicyConfig,
    };
    expect(
      evaluateConversionPolicy({
        businessAgentPaused: false,
        businessTreasuryPaused: false,
        globalKillSwitchEnabled: true,
        sourceAsset: 'USDT',
        destinationAsset: 'cNGN',
        amountMinorEquivalent: 1000,
        policy: disabledPolicy,
      }).decision,
    ).toBe('denied');

    const enabledPolicy = {
      version: 2,
      config: { ...disabledPolicy.config, enabled: true },
    };
    const expired = evaluateConversionPolicy({
      businessAgentPaused: false,
      businessTreasuryPaused: false,
      globalKillSwitchEnabled: true,
      sourceAsset: 'USDT',
      destinationAsset: 'cNGN',
      amountMinorEquivalent: 1000,
      quoteExpiresAtMs: Date.now() - 1000,
      policy: enabledPolicy,
    });
    expect(expired.decision).toBe('denied');
    expect(expired.reasonCode).toBe('QUOTE_EXPIRED');
  });
});
