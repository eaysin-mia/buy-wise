import type { UserPreferenceDto } from '@buywise/dtos/me';
import { describe, expect, it } from 'vitest';
import {
  buildAmbiguousProductClarification,
  canTransitionActionStatus,
  computeNotificationPreferenceNeeds,
  doesActionRequireAccount,
  evaluateAlertActionSlots,
  hasNonEmptyPreferencePatch,
  parsePendingActionReply,
} from '../domain/research-action.rules.js';

function makePreference(
  overrides: Partial<UserPreferenceDto> = {},
): UserPreferenceDto {
  return {
    id: '65f1a2b3c4d5e6f7a8b9c001',
    userId: 'user-1',
    country: 'BD',
    currency: 'BDT',
    locale: 'en-BD',
    budgetSensitivity: 'MEDIUM',
    longevityPreference: 'MEDIUM',
    repairabilityImportance: 'LOW',
    warrantyImportance: 'HIGH',
    localSellerPreference: 'HIGH',
    premiumPreference: 'NEUTRAL',
    preferredBrandIds: [],
    avoidedBrandIds: [],
    notifications: { email: false, webPush: false, inApp: true },
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('research-action.rules', () => {
  it('gates user-state mutations as account-only while allowing catalog/compare actions for sessions', () => {
    expect(doesActionRequireAccount('CREATE_PRICE_ALERT')).toBe(true);
    expect(doesActionRequireAccount('SAVE_PRODUCT')).toBe(true);
    expect(doesActionRequireAccount('SET_USER_PREFERENCE')).toBe(true);
    expect(doesActionRequireAccount('INGEST_PRODUCT_URL')).toBe(false);
    expect(doesActionRequireAccount('REFRESH_PRODUCT')).toBe(false);
    expect(doesActionRequireAccount('COMPARE_VARIANTS')).toBe(false);
  });

  it('enforces valid atomic status transitions', () => {
    expect(canTransitionActionStatus('READY_TO_CONFIRM', 'EXECUTING')).toBe(
      true,
    );
    expect(canTransitionActionStatus('EXECUTING', 'EXECUTED')).toBe(true);
    expect(canTransitionActionStatus('EXECUTING', 'READY_TO_CONFIRM')).toBe(
      true,
    );
    expect(canTransitionActionStatus('EXECUTED', 'EXECUTING')).toBe(false);
    expect(canTransitionActionStatus('CANCELLED', 'EXECUTING')).toBe(false);
  });

  it('detects disabled notification channels and suggests preferencePatch', () => {
    const needs = computeNotificationPreferenceNeeds(
      ['EMAIL', 'IN_APP'],
      makePreference({
        notifications: { email: false, webPush: false, inApp: true },
      }),
    );

    expect(needs.missingFields).toEqual(['preference.notifications.email']);
    expect(needs.suggestedPatch).toEqual({
      notifications: { email: true },
    });
    expect(needs.clarification?.key).toBe('enable_notification_channels');
    expect(needs.clarification?.options.length).toBe(2);
  });

  it('asks for TARGET_PRICE when PERCENT_DROP is requested without an active price baseline', () => {
    const evaluation = evaluateAlertActionSlots({
      action: {
        type: 'CREATE_PRICE_ALERT',
        productName: 'Samsung Galaxy A55',
        alertType: 'PERCENT_DROP',
        percentDrop: 10,
        currency: 'BDT',
        country: 'BD',
        channels: ['IN_APP'],
        sellerIds: [],
        sellerNames: [],
      },
      preference: makePreference({
        notifications: { email: true, webPush: false, inApp: true },
      }),
      hasActivePriceBaseline: false,
    });

    expect(evaluation.status).toBe('NEEDS_INPUT');
    expect(evaluation.missingFields).toContain('targetPriceMinor');
    expect(evaluation.clarifications[0]?.key).toBe('target_price');
  });

  it('returns READY_TO_CONFIRM when alert slots and preferences are satisfied', () => {
    const evaluation = evaluateAlertActionSlots({
      action: {
        type: 'CREATE_PRICE_ALERT',
        productName: 'Samsung Galaxy A55',
        alertType: 'TARGET_PRICE',
        targetPriceMinor: 3800000,
        currency: 'BDT',
        country: 'BD',
        channels: ['IN_APP', 'EMAIL'],
        sellerIds: [],
        sellerNames: [],
      },
      preference: makePreference({
        notifications: { email: true, webPush: false, inApp: true },
      }),
      hasActivePriceBaseline: true,
    });

    expect(evaluation.status).toBe('READY_TO_CONFIRM');
    expect(evaluation.missingFields).toEqual([]);
    expect(evaluation.clarifications).toEqual([]);
  });

  it('validates preference patch emptiness and builds ambiguous product clarification', () => {
    expect(hasNonEmptyPreferencePatch(undefined)).toBe(false);
    expect(hasNonEmptyPreferencePatch({})).toBe(false);
    expect(hasNonEmptyPreferencePatch({ country: 'BD' })).toBe(true);

    const clar = buildAmbiguousProductClarification([
      { id: '1', name: 'Galaxy A55' },
      { id: '2', name: 'OnePlus Nord CE 5' },
    ]);
    expect(clar.key).toBe('target_product');
    expect(clar.options).toEqual(['Galaxy A55', 'OnePlus Nord CE 5']);
  });

  it('deterministically parses pending NEEDS_INPUT replies for price, channels, and preferences', () => {
    const parsedPrice = parsePendingActionReply('target_price: 35k', {
      action: {
        type: 'CREATE_PRICE_ALERT',
        productName: 'Nothing Phone (2a)',
        alertType: 'TARGET_PRICE',
        currency: 'BDT',
        country: 'BD',
        channels: ['IN_APP'],
        sellerIds: [],
        sellerNames: [],
      },
      clarifications: [
        { key: 'target_price', question: 'Target price?', options: [] },
      ],
    });
    expect(parsedPrice.targetPriceMinor).toBe(3500000);

    const parsedPref = parsePendingActionReply('Yes, enable Email', {
      action: {
        type: 'CREATE_PRICE_ALERT',
        productName: 'Nothing Phone (2a)',
        alertType: 'TARGET_PRICE',
        targetPriceMinor: 3500000,
        currency: 'BDT',
        country: 'BD',
        channels: ['EMAIL'],
        sellerIds: [],
        sellerNames: [],
      },
      clarifications: [
        {
          key: 'enable_notification_channels',
          question: 'Enable Email?',
          options: ['Yes, enable Email', 'Use In-app only'],
        },
      ],
      preferencePatch: { notifications: { email: true } },
    });
    expect(parsedPref.preferencePatch).toEqual({
      notifications: { email: true },
    });
  });

  it('asks seller_scope when availableSellers exist and parses Any verified store vs specific platform', () => {
    const baseAction = {
      type: 'CREATE_PRICE_ALERT' as const,
      productName: 'Nothing Phone (2a) 5G',
      alertType: 'TARGET_PRICE' as const,
      targetPriceMinor: 2500000,
      currency: 'BDT',
      country: 'BD',
      channels: ['IN_APP' as const, 'EMAIL' as const],
      sellerIds: [] as string[],
      sellerNames: [] as string[],
    };

    const needsSeller = evaluateAlertActionSlots({
      action: baseAction,
      preference: makePreference({
        notifications: { email: true, webPush: false, inApp: true },
      }),
      hasActivePriceBaseline: true,
      availableSellers: [
        { sellerId: '65f1a2b3c4d5e6f7a8b9c111', sellerName: 'startech.com.bd' },
        { sellerId: '65f1a2b3c4d5e6f7a8b9c222', sellerName: 'ryans.com' },
      ],
      sellerScopeAnswered: false,
    });

    expect(needsSeller.status).toBe('NEEDS_INPUT');
    expect(needsSeller.missingFields).toContain('sellerScope');
    expect(needsSeller.clarifications[0]?.key).toBe('seller_scope');
    expect(needsSeller.clarifications[0]?.options).toEqual([
      'Any verified store',
      'startech.com.bd',
      'ryans.com',
    ]);

    const answeredAny = parsePendingActionReply('Any verified store', {
      action: baseAction,
      clarifications: needsSeller.clarifications,
    });
    expect(answeredAny.sellerSelection).toBe('ANY');

    const answeredSpecific = parsePendingActionReply('startech.com.bd', {
      action: baseAction,
      clarifications: needsSeller.clarifications,
    });
    expect(answeredSpecific.sellerSelection).toBe('startech.com.bd');

    const readyAfterAnswer = evaluateAlertActionSlots({
      action: baseAction,
      preference: makePreference({
        notifications: { email: true, webPush: false, inApp: true },
      }),
      hasActivePriceBaseline: true,
      availableSellers: [
        { sellerId: '65f1a2b3c4d5e6f7a8b9c111', sellerName: 'startech.com.bd' },
      ],
      sellerScopeAnswered: true,
    });
    expect(readyAfterAnswer.status).toBe('READY_TO_CONFIRM');
    expect(readyAfterAnswer.clarifications).toEqual([]);
  });
});
