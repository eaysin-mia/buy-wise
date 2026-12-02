import { z } from "zod"
import {
  ImportanceLevelSchema,
  PremiumPreferenceSchema,
  PriceStatusSchema,
} from "../enums.js"
import {
  CursorPaginationQuerySchema,
  createCursorPaginatedSchema,
} from "../pagination.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
} from "../primitives.js"

export const NotificationPreferencesSchema = z.object({
  email: z.boolean(),
  webPush: z.boolean(),
  inApp: z.boolean(),
})
export type NotificationPreferencesDto = z.infer<
  typeof NotificationPreferencesSchema
>

export const UserPreferenceSchema = z.object({
  id: ObjectIdStringSchema.nullable(),
  userId: z.string().min(1),
  country: CountryCodeSchema.nullable(),
  currency: CurrencyCodeSchema.nullable(),
  locale: z.string().min(2).max(20).nullable(),
  budgetSensitivity: ImportanceLevelSchema.nullable(),
  longevityPreference: ImportanceLevelSchema.nullable(),
  repairabilityImportance: ImportanceLevelSchema.nullable(),
  warrantyImportance: ImportanceLevelSchema.nullable(),
  localSellerPreference: ImportanceLevelSchema.nullable(),
  premiumPreference: PremiumPreferenceSchema.nullable(),
  preferredBrandIds: z.array(ObjectIdStringSchema).max(50),
  avoidedBrandIds: z.array(ObjectIdStringSchema).max(50),
  notifications: NotificationPreferencesSchema,
  createdAt: IsoDateTimeSchema.nullable(),
  updatedAt: IsoDateTimeSchema.nullable(),
})
export type UserPreferenceDto = z.infer<typeof UserPreferenceSchema>

export const UpsertUserPreferenceSchema = z
  .object({
    country: CountryCodeSchema.nullable().optional(),
    currency: CurrencyCodeSchema.nullable().optional(),
    locale: z.string().min(2).max(20).nullable().optional(),
    budgetSensitivity: ImportanceLevelSchema.nullable().optional(),
    longevityPreference: ImportanceLevelSchema.nullable().optional(),
    repairabilityImportance: ImportanceLevelSchema.nullable().optional(),
    warrantyImportance: ImportanceLevelSchema.nullable().optional(),
    localSellerPreference: ImportanceLevelSchema.nullable().optional(),
    premiumPreference: PremiumPreferenceSchema.nullable().optional(),
    preferredBrandIds: z.array(ObjectIdStringSchema).max(50).optional(),
    avoidedBrandIds: z.array(ObjectIdStringSchema).max(50).optional(),
    notifications: NotificationPreferencesSchema.optional(),
  })
  .refine((val) => val.notifications?.webPush !== true, {
    message: "Web push notifications are not supported in Phase 2",
    path: ["notifications", "webPush"],
  })
export type UpsertUserPreferenceDto = z.infer<typeof UpsertUserPreferenceSchema>

export const SavedProductTrackingSchema = z.object({
  enabled: z.boolean(),
  enabledAt: IsoDateTimeSchema.optional(),
})
export type SavedProductTrackingDto = z.infer<typeof SavedProductTrackingSchema>

export const SavedProductSchema = z.object({
  id: ObjectIdStringSchema,
  userId: z.string().min(1),
  productId: ObjectIdStringSchema,
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  preferredSellerIds: z.array(ObjectIdStringSchema).max(20),
  notes: z.string().max(2000).optional(),
  tags: z.array(z.string().min(1).max(40)).max(20),
  tracking: SavedProductTrackingSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type SavedProductDto = z.infer<typeof SavedProductSchema>

export const SaveProductSchema = z.object({
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema.default("BD"),
  preferredSellerIds: z.array(ObjectIdStringSchema).max(20).optional(),
  notes: z.string().max(2000).optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  tracking: z
    .object({
      enabled: z.boolean(),
    })
    .optional(),
})
export type SaveProductDto = z.infer<typeof SaveProductSchema>

export const UpdateSavedProductSchema = z.object({
  preferredSellerIds: z.array(ObjectIdStringSchema).max(20).optional(),
  notes: z.string().max(2000).nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(20).optional(),
  tracking: z
    .object({
      enabled: z.boolean(),
    })
    .optional(),
})
export type UpdateSavedProductDto = z.infer<typeof UpdateSavedProductSchema>

export const ListSavedProductsQuerySchema = CursorPaginationQuerySchema.extend({
  trackingOnly: z.coerce.boolean().optional(),
})
export type ListSavedProductsQueryDto = z.infer<
  typeof ListSavedProductsQuerySchema
>

export const SavedProductListResponseSchema =
  createCursorPaginatedSchema(SavedProductSchema)
export type SavedProductListResponseDto = z.infer<
  typeof SavedProductListResponseSchema
>

export const WatchlistItemSchema = z.object({
  saved: SavedProductSchema,
  productName: z.string().min(1).optional(),
  productSlug: z.string().min(1).optional(),
  variantLabel: z.string().min(1).optional(),
  activeAlertsCount: z.number().int().min(0),
  currentLowestMinor: z.number().int().optional(),
  currency: CurrencyCodeSchema.optional(),
  priceStatus: PriceStatusSchema.optional(),
  change7dPercent: z.number().optional(),
  lastCheckedAt: IsoDateTimeSchema.optional(),
})
export type WatchlistItemDto = z.infer<typeof WatchlistItemSchema>

export const WatchlistResponseSchema = z.object({
  items: z.array(WatchlistItemSchema),
  activeAlertsCount: z.number().int().min(0),
})
export type WatchlistResponseDto = z.infer<typeof WatchlistResponseSchema>
