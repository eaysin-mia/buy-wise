import { describe, expect, it } from 'vitest';
import type { PriceAlertDto } from '@buywise/dtos/alerts';
import {
  buildAlertRuleKey,
  evaluateAlertAgainstOffer,
  intersectNotificationChannels,
} from '../domain/alerts.rules.js';

function makeAlert(overrides: Partial<PriceAlertDto> = {}): PriceAlertDto {
  return {
    id: '507f1f77bcf86cd799439011',
    userId: 'user-1',
    productId: '507f1f77bcf86cd799439012',
    variantId: '507f1f77bcf86cd799439013',
    country: 'BD',
    currency: 'BDT',
    type: 'TARGET_PRICE',
    basis: 'ITEM_PRICE',
    targetPriceMinor: 1500000,
    sellerIds: [],
    conditions: ['NEW'],
    mode: 'ONCE',
    cooldownHours: 24,
    channels: ['IN_APP', 'EMAIL'],
    ruleKey: 'TARGET_PRICE|ITEM_PRICE|1500000|||NEW',
    status: 'ACTIVE',
    triggerCount: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('alerts.rules', () => {
  it('builds deterministic ruleKey regardless of seller/condition order', () => {
    const a = buildAlertRuleKey({
      type: 'TARGET_PRICE',
      basis: 'ITEM_PRICE',
      targetPriceMinor: 1000,
      sellerIds: ['s2', 's1'],
      conditions: ['OPEN_BOX', 'NEW'],
    });
    const b = buildAlertRuleKey({
      type: 'TARGET_PRICE',
      basis: 'ITEM_PRICE',
      targetPriceMinor: 1000,
      sellerIds: ['s1', 's2'],
      conditions: ['NEW', 'OPEN_BOX'],
    });
    expect(a).toBe(b);
  });

  it('skips ESTIMATED_TOTAL evaluation when shippingMinor is missing', () => {
    const alert = makeAlert({ basis: 'ESTIMATED_TOTAL' });
    const res = evaluateAlertAgainstOffer(alert, {
      sellerId: 's1',
      condition: 'NEW',
      availability: 'IN_STOCK',
      priceMinor: 1200000,
    });
    expect(res.triggered).toBe(false);
  });

  it('enforces REPEATING cooldown and strictly lower price', () => {
    const now = Date.parse('2026-01-02T00:00:00.000Z');
    const alert = makeAlert({
      mode: 'REPEATING',
      cooldownHours: 24,
      lastTriggeredAt: '2026-01-01T12:00:00.000Z',
      lastTriggeredPriceMinor: 1400000,
    });

    const tooSoon = evaluateAlertAgainstOffer(
      alert,
      {
        sellerId: 's1',
        condition: 'NEW',
        availability: 'IN_STOCK',
        priceMinor: 1300000,
      },
      now,
    );
    expect(tooSoon.triggered).toBe(false);

    const afterCooldownSamePrice = evaluateAlertAgainstOffer(
      alert,
      {
        sellerId: 's1',
        condition: 'NEW',
        availability: 'IN_STOCK',
        priceMinor: 1400000,
      },
      now + 24 * 60 * 60 * 1000,
    );
    expect(afterCooldownSamePrice.triggered).toBe(false);

    const afterCooldownLower = evaluateAlertAgainstOffer(
      alert,
      {
        sellerId: 's1',
        condition: 'NEW',
        availability: 'IN_STOCK',
        priceMinor: 1300000,
      },
      now + 24 * 60 * 60 * 1000,
    );
    expect(afterCooldownLower.triggered).toBe(true);
  });

  it('intersects requested channels with user notification preferences', () => {
    const resDisabled = intersectNotificationChannels(
      ['EMAIL', 'IN_APP', 'WEB_PUSH'],
      {
        email: false,
        webPush: false,
        inApp: true,
      },
    );
    expect(resDisabled.sendChannels).toEqual(['IN_APP']);
    expect(resDisabled.skippedChannels).toEqual(['EMAIL', 'WEB_PUSH']);

    const resEnabled = intersectNotificationChannels(
      ['EMAIL', 'IN_APP', 'WEB_PUSH'],
      {
        email: false,
        webPush: true,
        inApp: true,
      },
    );
    expect(resEnabled.sendChannels).toEqual(['IN_APP', 'WEB_PUSH']);
    expect(resEnabled.skippedChannels).toEqual(['EMAIL']);
  });
});
