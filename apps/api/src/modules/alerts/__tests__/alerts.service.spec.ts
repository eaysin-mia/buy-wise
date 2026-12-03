import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { MeService } from '#modules/me/application/me.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { AlertsService } from '../application/alerts.service.js';
import { AlertBaselineMissingError } from '../domain/alerts.errors.js';
import { ALERT_EMAIL_PORT } from '../email/alert-email.port.js';
import { ALERT_PUSH_PORT } from '../push/alert-push.port.js';
import { AlertsRepository } from '../repositories/alerts.repository.js';
import { PushSubscriptionsRepository } from '../repositories/push-subscription.repository.js';

function makeSession(): AuthSessionDto {
  return {
    session: {
      id: 'sess-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    },
    user: {
      id: 'user-1',
      name: 'Test User',
      email: 'user@example.com',
      emailVerified: true,
      isAnonymous: false,
      role: 'user',
    },
  };
}

async function createAlertsService(overrides: {
  readonly repo?: Record<string, unknown>;
  readonly pushRepo?: Record<string, unknown>;
  readonly meService?: Record<string, unknown>;
  readonly catalog?: Record<string, unknown>;
  readonly prices?: Record<string, unknown>;
  readonly pushPort?: Record<string, unknown>;
}) {
  const mod = await Test.createTestingModule({
    providers: [
      AlertsService,
      { provide: AlertsRepository, useValue: overrides.repo ?? {} },
      {
        provide: PushSubscriptionsRepository,
        useValue: overrides.pushRepo ?? {},
      },
      {
        provide: MeService,
        useValue: {
          assertAccount: (s: AuthSessionDto | null) => s?.user.id ?? 'user-1',
          ...overrides.meService,
        },
      },
      { provide: CatalogService, useValue: overrides.catalog ?? {} },
      { provide: PricesService, useValue: overrides.prices ?? {} },
      { provide: ALERT_EMAIL_PORT, useValue: { send: vi.fn() } },
      {
        provide: ALERT_PUSH_PORT,
        useValue: overrides.pushPort ?? {
          isConfigured: () => false,
          getPublicKey: () => null,
          send: vi.fn(),
        },
      },
    ],
  }).compile();
  return mod.get(AlertsService);
}

describe('AlertsService', () => {
  it('rejects PERCENT_DROP creation when no active currentLowest exists', async () => {
    const service = await createAlertsService({
      repo: {
        findAlertByIdempotencyKey: vi.fn().mockResolvedValue(null),
        findActiveAlertByRuleKey: vi.fn().mockResolvedValue(null),
      },
      catalog: {
        findVariantById: vi.fn().mockResolvedValue({
          id: '507f1f77bcf86cd799439013',
          productId: '507f1f77bcf86cd799439012',
        }),
      },
      prices: {
        getPriceSummary: vi.fn().mockResolvedValue(null),
      },
    });

    await expect(
      service.createAlert(
        makeSession(),
        {
          variantId: '507f1f77bcf86cd799439013',
          country: 'BD',
          currency: 'BDT',
          type: 'PERCENT_DROP',
          basis: 'ITEM_PRICE',
          percentDrop: 10,
          sellerIds: [],
          conditions: ['NEW'],
          mode: 'ONCE',
          cooldownHours: 24,
          channels: ['IN_APP'],
        },
        'idem-alert-1234',
      ),
    ).rejects.toThrow(AlertBaselineMissingError);
  });

  it('replays alert creation on matching Idempotency-Key within 24h', async () => {
    const existing = { id: '507f1f77bcf86cd799439099' };
    const createOrReplayAlert = vi.fn();
    const service = await createAlertsService({
      repo: {
        findAlertByIdempotencyKey: vi.fn().mockResolvedValue(existing),
        createOrReplayAlert,
      },
    });

    const res = await service.createAlert(
      makeSession(),
      {
        variantId: '507f1f77bcf86cd799439013',
        country: 'BD',
        currency: 'BDT',
        type: 'TARGET_PRICE',
        basis: 'ITEM_PRICE',
        targetPriceMinor: 100000,
        sellerIds: [],
        conditions: ['NEW'],
        mode: 'ONCE',
        cooldownHours: 24,
        channels: ['IN_APP'],
      },
      'idem-alert-replay',
    );
    expect(res).toEqual(existing);
    expect(createOrReplayAlert).not.toHaveBeenCalled();
  });

  it('dispatches WEB_PUSH to active subscriptions and deletes EXPIRED_410 endpoints', async () => {
    const deleteById = vi.fn().mockResolvedValue(undefined);
    const createNotificationIfNew = vi.fn().mockResolvedValue(undefined);
    const recordDeliveryOutcome = vi.fn().mockResolvedValue(undefined);
    const recordAlertEvaluation = vi.fn().mockResolvedValue(undefined);

    const pushSend = vi
      .fn()
      .mockResolvedValueOnce({ outcome: 'EXPIRED_410', statusCode: 410 })
      .mockResolvedValueOnce({ outcome: 'SENT', statusCode: 201 });

    const service = await createAlertsService({
      repo: {
        findActiveAlertsByVariant: vi.fn().mockResolvedValue([
          {
            id: '507f1f77bcf86cd799439051',
            userId: 'user-1',
            productId: '507f1f77bcf86cd799439012',
            variantId: '507f1f77bcf86cd799439013',
            country: 'BD',
            currency: 'BDT',
            type: 'TARGET_PRICE',
            basis: 'ITEM_PRICE',
            targetPriceMinor: 150000,
            sellerIds: [],
            conditions: ['NEW'],
            mode: 'ONCE',
            cooldownHours: 24,
            channels: ['WEB_PUSH'],
            ruleKey: 'TARGET_PRICE|ITEM_PRICE|150000',
            status: 'ACTIVE',
            triggerCount: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
        createNotificationIfNew,
        recordDeliveryOutcome,
        recordAlertEvaluation,
      },
      meService: {
        getNotificationPreferencesForUser: vi.fn().mockResolvedValue({
          email: false,
          webPush: true,
          inApp: false,
        }),
      },
      pushRepo: {
        listTargetsByUser: vi.fn().mockResolvedValue([
          {
            id: '507f1f77bcf86cd799439061',
            endpoint: 'https://push.example/expired',
            keys: { p256dh: 'k1', auth: 'a1' },
          },
          {
            id: '507f1f77bcf86cd799439062',
            endpoint: 'https://push.example/valid',
            keys: { p256dh: 'k2', auth: 'a2' },
          },
        ]),
        deleteById,
      },
      pushPort: {
        isConfigured: () => true,
        getPublicKey: () => 'pub-key',
        send: pushSend,
      },
    });

    const result = await service.evaluateAlertsForOffer({
      variantId: '507f1f77bcf86cd799439013',
      country: 'BD',
      listingId: '507f1f77bcf86cd799439071',
      sellerId: '507f1f77bcf86cd799439072',
      priceMinor: 120000,
      currency: 'BDT',
      condition: 'NEW',
      availability: 'IN_STOCK',
    });

    expect(result).toEqual({ evaluated: 1, triggered: 1 });
    expect(deleteById).toHaveBeenCalledWith('507f1f77bcf86cd799439061');
    expect(deleteById).toHaveBeenCalledTimes(1);
    expect(createNotificationIfNew).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'WEB_PUSH',
        deliveryStatus: 'SENT',
      }),
    );
    expect(recordDeliveryOutcome).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439051',
      true,
    );
  });
});
