import type { SavedProductDto, UserPreferenceDto } from '@buywise/dtos/me';
import type { SavedProductDocument } from './saved-product.schema.js';
import type { UserPreferenceDocument } from './user-preference.schema.js';

export function toUserPreferenceDto(
  doc: UserPreferenceDocument,
): UserPreferenceDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId,
    country: doc.country ?? null,
    currency: doc.currency ?? null,
    locale: doc.locale ?? null,
    budgetSensitivity: doc.budgetSensitivity ?? null,
    longevityPreference: doc.longevityPreference ?? null,
    repairabilityImportance: doc.repairabilityImportance ?? null,
    warrantyImportance: doc.warrantyImportance ?? null,
    localSellerPreference: doc.localSellerPreference ?? null,
    premiumPreference: doc.premiumPreference ?? null,
    preferredBrandIds: doc.preferredBrandIds.map((id) => id.toString()),
    avoidedBrandIds: doc.avoidedBrandIds.map((id) => id.toString()),
    notifications: {
      email: doc.notifications.email,
      webPush: doc.notifications.webPush,
      inApp: doc.notifications.inApp,
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function defaultUserPreferenceDto(userId: string): UserPreferenceDto {
  return {
    id: null,
    userId,
    country: null,
    currency: null,
    locale: null,
    budgetSensitivity: null,
    longevityPreference: null,
    repairabilityImportance: null,
    warrantyImportance: null,
    localSellerPreference: null,
    premiumPreference: null,
    preferredBrandIds: [],
    avoidedBrandIds: [],
    notifications: {
      email: true,
      webPush: false,
      inApp: true,
    },
    createdAt: null,
    updatedAt: null,
  };
}

export function toSavedProductDto(doc: SavedProductDocument): SavedProductDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId,
    productId: doc.productId.toString(),
    variantId: doc.variantId.toString(),
    country: doc.country,
    preferredSellerIds: doc.preferredSellerIds.map((id) => id.toString()),
    notes: doc.notes,
    tags: [...doc.tags],
    tracking: {
      enabled: doc.tracking.enabled,
      enabledAt: doc.tracking.enabledAt?.toISOString(),
    },
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
