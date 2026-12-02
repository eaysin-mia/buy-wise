import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { MeService } from '#modules/me/application/me.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { AlertsService } from '../application/alerts.service.js';
import { AlertBaselineMissingError } from '../domain/alerts.errors.js';
import { ALERT_EMAIL_PORT } from '../email/alert-email.port.js';
import { AlertsRepository } from '../repositories/alerts.repository.js';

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
  readonly catalog?: Record<string, unknown>;
  readonly prices?: Record<string, unknown>;
}) {
  const mod = await Test.createTestingModule({
    providers: [
      AlertsService,
      { provide: AlertsRepository, useValue: overrides.repo ?? {} },
      {
        provide: MeService,
        useValue: {
          assertAccount: (s: AuthSessionDto | null) => s?.user.id ?? 'user-1',
        },
      },
      { provide: CatalogService, useValue: overrides.catalog ?? {} },
      { provide: PricesService, useValue: overrides.prices ?? {} },
      { provide: ALERT_EMAIL_PORT, useValue: { send: vi.fn() } },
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
});
