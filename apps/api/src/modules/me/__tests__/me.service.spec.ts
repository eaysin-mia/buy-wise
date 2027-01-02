import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import { MeService } from '../application/me.service.js';
import {
  AccountRequiredError,
  SavedProductCapReachedError,
} from '../domain/me.errors.js';
import { MeRepository } from '../repositories/me.repository.js';

function makeSession(isAnonymous = false): AuthSessionDto {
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
      isAnonymous,
      role: 'user',
    },
  };
}

async function createMeService(overrides: {
  readonly repo?: Record<string, unknown>;
  readonly catalog?: Record<string, unknown>;
  readonly prices?: Record<string, unknown>;
}) {
  const mod = await Test.createTestingModule({
    providers: [
      MeService,
      { provide: MeRepository, useValue: overrides.repo ?? {} },
      { provide: CatalogService, useValue: overrides.catalog ?? {} },
      { provide: PricesService, useValue: overrides.prices ?? {} },
    ],
  }).compile();
  return mod.get(MeService);
}

describe('MeService', () => {
  it('rejects anonymous users with AccountRequiredError', async () => {
    const service = await createMeService({});

    await expect(service.getPreferences(makeSession(true))).rejects.toThrow(
      AccountRequiredError,
    );
  });

  it('returns default empty preferences when no document exists yet', async () => {
    const service = await createMeService({
      repo: {
        findPreferenceByUser: vi.fn().mockResolvedValue(null),
      },
    });

    const prefs = await service.getPreferences(makeSession(false));
    expect(prefs.id).toBeNull();
    expect(prefs.country).toBeNull();
    expect(prefs.notifications).toEqual({
      email: true,
      webPush: false,
      inApp: true,
    });
  });

  it('replays saved product on matching Idempotency-Key within 24h', async () => {
    const existingSaved = {
      id: '507f1f77bcf86cd799439011',
      userId: 'user-1',
      productId: '507f1f77bcf86cd799439012',
      variantId: '507f1f77bcf86cd799439013',
      country: 'BD',
      preferredSellerIds: [],
      tags: [],
      tracking: { enabled: true },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const createOrReplaySaved = vi.fn();
    const service = await createMeService({
      repo: {
        findSavedByIdempotencyKey: vi.fn().mockResolvedValue(existingSaved),
        createOrReplaySaved,
      },
    });

    const result = await service.saveProduct(
      makeSession(false),
      { variantId: '507f1f77bcf86cd799439013', country: 'BD' },
      'idem-key-1234',
    );
    expect(result).toEqual(existingSaved);
    expect(createOrReplaySaved).not.toHaveBeenCalled();
  });

  it('enforces 200 saved products cap', async () => {
    const service = await createMeService({
      repo: {
        findSavedByIdempotencyKey: vi.fn().mockResolvedValue(null),
        findSavedByVariant: vi.fn().mockResolvedValue(null),
        countSavedByUser: vi.fn().mockResolvedValue(200),
      },
      catalog: {
        findVariantById: vi.fn().mockResolvedValue({
          id: '507f1f77bcf86cd799439013',
          productId: '507f1f77bcf86cd799439012',
        }),
      },
    });

    await expect(
      service.saveProduct(
        makeSession(false),
        { variantId: '507f1f77bcf86cd799439013', country: 'BD' },
        'idem-key-5678',
      ),
    ).rejects.toThrow(SavedProductCapReachedError);
  });

  it('deduplicates brand IDs and strips overlapping brands from avoidedBrandIds', async () => {
    const upsertPreference = vi.fn().mockResolvedValue({
      id: '507f1f77bcf86cd799439011',
      userId: 'user-1',
      country: null,
      currency: null,
      locale: null,
      budgetSensitivity: null,
      longevityPreference: null,
      repairabilityImportance: null,
      warrantyImportance: null,
      localSellerPreference: null,
      premiumPreference: null,
      preferredBrandIds: ['507f1f77bcf86cd799439021'],
      avoidedBrandIds: ['507f1f77bcf86cd799439022'],
      notifications: { email: true, webPush: true, inApp: true },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    const service = await createMeService({
      repo: { upsertPreference },
    });

    await service.upsertPreferences(makeSession(false), {
      preferredBrandIds: [
        '507f1f77bcf86cd799439021',
        '507f1f77bcf86cd799439021',
      ],
      avoidedBrandIds: [
        '507f1f77bcf86cd799439021',
        '507f1f77bcf86cd799439022',
        '507f1f77bcf86cd799439022',
      ],
      notifications: { email: true, webPush: true, inApp: true },
    });

    expect(upsertPreference).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        preferredBrandIds: ['507f1f77bcf86cd799439021'],
        avoidedBrandIds: ['507f1f77bcf86cd799439022'],
        notifications: { email: true, webPush: true, inApp: true },
      }),
    );
  });
});
