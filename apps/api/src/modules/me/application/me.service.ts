import { Injectable } from '@nestjs/common';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type {
  ListSavedProductsQueryDto,
  NotificationPreferencesDto,
  SavedProductDto,
  SavedProductListResponseDto,
  SaveProductDto,
  UpdateSavedProductDto,
  UpsertUserPreferenceDto,
  UserPreferenceDto,
  WatchlistItemDto,
  WatchlistResponseDto,
} from '@buywise/dtos/me';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { PricesService } from '#modules/prices/application/prices.service.js';
import {
  AccountRequiredError,
  SavedProductCapReachedError,
  SavedProductNotFoundError,
  SavedProductVariantNotFoundError,
} from '../domain/me.errors.js';
import { defaultUserPreferenceDto } from '../repositories/me.mapper.js';
import { MeRepository } from '../repositories/me.repository.js';

const SAVED_PRODUCTS_CAP = 200;
const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class MeService {
  constructor(
    private readonly repo: MeRepository,
    private readonly catalog: CatalogService,
    private readonly prices: PricesService,
  ) {}

  assertAccount(session: AuthSessionDto | null): string {
    if (!session || session.user.isAnonymous) {
      throw new AccountRequiredError();
    }
    return session.user.id;
  }

  async getPreferences(
    session: AuthSessionDto | null,
  ): Promise<UserPreferenceDto> {
    const userId = this.assertAccount(session);
    const existing = await this.repo.findPreferenceByUser(userId);
    return existing ?? defaultUserPreferenceDto(userId);
  }

  async getNotificationPreferencesForUser(
    userId: string,
  ): Promise<NotificationPreferencesDto> {
    const existing = await this.repo.findPreferenceByUser(userId);
    return (
      existing?.notifications ?? {
        email: true,
        webPush: false,
        inApp: true,
      }
    );
  }

  async upsertPreferences(
    session: AuthSessionDto | null,
    input: UpsertUserPreferenceDto,
  ): Promise<UserPreferenceDto> {
    const userId = this.assertAccount(session);
    const preferredBrandIds = input.preferredBrandIds
      ? [...new Set(input.preferredBrandIds)]
      : undefined;
    const preferredSet = preferredBrandIds ? new Set(preferredBrandIds) : null;
    const avoidedBrandIds = input.avoidedBrandIds
      ? [...new Set(input.avoidedBrandIds)].filter(
          (id) => !preferredSet?.has(id),
        )
      : undefined;

    return this.repo.upsertPreference(userId, {
      ...input,
      ...(preferredBrandIds !== undefined ? { preferredBrandIds } : {}),
      ...(avoidedBrandIds !== undefined ? { avoidedBrandIds } : {}),
    });
  }

  async listSaved(
    session: AuthSessionDto | null,
    query: ListSavedProductsQueryDto,
  ): Promise<SavedProductListResponseDto> {
    const userId = this.assertAccount(session);
    return this.repo.listSaved(userId, query);
  }

  async saveProduct(
    session: AuthSessionDto | null,
    input: SaveProductDto,
    idempotencyKey: string,
  ): Promise<SavedProductDto> {
    const userId = this.assertAccount(session);

    const windowStart = new Date(Date.now() - IDEMPOTENCY_WINDOW_MS);
    const replayed = await this.repo.findSavedByIdempotencyKey(
      userId,
      idempotencyKey,
      windowStart,
    );
    if (replayed) {
      return replayed;
    }

    const existingVariant = await this.repo.findSavedByVariant(
      userId,
      input.variantId,
      input.country,
    );
    if (existingVariant) {
      return existingVariant;
    }

    const variant = await this.catalog.findVariantById(input.variantId);
    if (!variant) {
      throw new SavedProductVariantNotFoundError(input.variantId);
    }

    const count = await this.repo.countSavedByUser(userId);
    if (count >= SAVED_PRODUCTS_CAP) {
      throw new SavedProductCapReachedError(SAVED_PRODUCTS_CAP);
    }

    return this.repo.createOrReplaySaved({
      userId,
      productId: variant.productId,
      variantId: input.variantId,
      country: input.country,
      preferredSellerIds: input.preferredSellerIds ?? [],
      notes: input.notes,
      tags: input.tags ?? [],
      trackingEnabled: input.tracking?.enabled ?? true,
      idempotencyKey,
    });
  }

  async updateSaved(
    session: AuthSessionDto | null,
    id: string,
    input: UpdateSavedProductDto,
  ): Promise<SavedProductDto> {
    const userId = this.assertAccount(session);
    const updated = await this.repo.updateSaved(userId, id, input);
    if (!updated) {
      throw new SavedProductNotFoundError(id);
    }
    return updated;
  }

  async deleteSaved(session: AuthSessionDto | null, id: string): Promise<void> {
    const userId = this.assertAccount(session);
    const deleted = await this.repo.deleteSaved(userId, id);
    if (!deleted) {
      throw new SavedProductNotFoundError(id);
    }
  }

  async getWatchlist(
    session: AuthSessionDto | null,
  ): Promise<WatchlistResponseDto> {
    const userId = this.assertAccount(session);
    const savedPage = await this.repo.listSaved(userId, {
      limit: 50,
      trackingOnly: true,
    });

    const items: WatchlistItemDto[] = await Promise.all(
      savedPage.items.map(async (saved) => {
        const [product, variant, summary] = await Promise.all([
          this.catalog.findProductById(saved.productId),
          this.catalog.findVariantById(saved.variantId),
          this.prices
            .getPriceSummary(saved.productId, {
              variantId: saved.variantId,
              country: saved.country,
              currency: 'BDT',
              condition: 'NEW',
            })
            .catch(() => null),
        ]);

        return {
          saved,
          productName: product?.name,
          productSlug: product?.slug,
          variantLabel: variant?.label,
          activeAlertsCount: 0,
          currentLowestMinor: summary?.currentLowest?.priceMinor,
          currency: summary?.currency,
          priceStatus: summary?.status,
          lastCheckedAt: summary?.computedAt,
        };
      }),
    );

    return {
      items,
      activeAlertsCount: 0,
    };
  }
}
