import { z } from "zod"
import {
  AlertModeSchema,
  AlertStatusReasonSchema,
  AlertStatusSchema,
  AlertTypeSchema,
  ConditionSchema,
  DeliveryStatusSchema,
  NotificationChannelSchema,
  NotificationTypeSchema,
  PriceBasisSchema,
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

export const PriceAlertSchema = z.object({
  id: ObjectIdStringSchema,
  userId: z.string().min(1),
  productId: ObjectIdStringSchema,
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  type: AlertTypeSchema,
  basis: PriceBasisSchema,
  targetPriceMinor: z.number().int().positive().optional(),
  percentDrop: z.number().positive().max(95).optional(),
  baselinePriceMinor: z.number().int().positive().optional(),
  sellerIds: z.array(ObjectIdStringSchema).max(20),
  conditions: z.array(ConditionSchema).min(1).max(4),
  mode: AlertModeSchema,
  cooldownHours: z.number().int().min(1).max(720),
  channels: z.array(NotificationChannelSchema).min(1).max(3),
  ruleKey: z.string().min(1),
  status: AlertStatusSchema,
  statusReason: AlertStatusReasonSchema.optional(),
  lastEvaluatedAt: IsoDateTimeSchema.optional(),
  lastTriggeredAt: IsoDateTimeSchema.optional(),
  lastTriggeredPriceMinor: z.number().int().positive().optional(),
  triggerCount: z.number().int().min(0),
  expiresAt: IsoDateTimeSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type PriceAlertDto = z.infer<typeof PriceAlertSchema>

export const CreatePriceAlertSchema = z
  .object({
    variantId: ObjectIdStringSchema,
    country: CountryCodeSchema.default("BD"),
    currency: CurrencyCodeSchema.default("BDT"),
    type: AlertTypeSchema,
    basis: PriceBasisSchema.default("ITEM_PRICE"),
    targetPriceMinor: z.number().int().positive().optional(),
    percentDrop: z.number().positive().max(95).optional(),
    sellerIds: z.array(ObjectIdStringSchema).max(20).default([]),
    conditions: z.array(ConditionSchema).min(1).max(4).default(["NEW"]),
    mode: AlertModeSchema.default("ONCE"),
    cooldownHours: z.number().int().min(1).max(720).default(24),
    channels: z
      .array(NotificationChannelSchema)
      .min(1)
      .max(3)
      .default(["IN_APP", "EMAIL"]),
    expiresAt: IsoDateTimeSchema.optional(),
  })
  .refine(
    (val) =>
      val.type !== "TARGET_PRICE" || val.targetPriceMinor !== undefined,
    {
      message: "targetPriceMinor is required for TARGET_PRICE alerts",
      path: ["targetPriceMinor"],
    }
  )
  .refine(
    (val) => val.type !== "PERCENT_DROP" || val.percentDrop !== undefined,
    {
      message: "percentDrop is required for PERCENT_DROP alerts",
      path: ["percentDrop"],
    }
  )
export type CreatePriceAlertDto = z.infer<typeof CreatePriceAlertSchema>

export const UpdatePriceAlertSchema = z.object({
  targetPriceMinor: z.number().int().positive().optional(),
  percentDrop: z.number().positive().max(95).optional(),
  sellerIds: z.array(ObjectIdStringSchema).max(20).optional(),
  conditions: z.array(ConditionSchema).min(1).max(4).optional(),
  mode: AlertModeSchema.optional(),
  cooldownHours: z.number().int().min(1).max(720).optional(),
  channels: z.array(NotificationChannelSchema).min(1).max(3).optional(),
  expiresAt: IsoDateTimeSchema.nullable().optional(),
})
export type UpdatePriceAlertDto = z.infer<typeof UpdatePriceAlertSchema>

export const ListPriceAlertsQuerySchema = CursorPaginationQuerySchema.extend({
  status: AlertStatusSchema.optional(),
})
export type ListPriceAlertsQueryDto = z.infer<typeof ListPriceAlertsQuerySchema>

export const PriceAlertListResponseSchema =
  createCursorPaginatedSchema(PriceAlertSchema)
export type PriceAlertListResponseDto = z.infer<
  typeof PriceAlertListResponseSchema
>

export const NotificationDataSchema = z.object({
  alertId: ObjectIdStringSchema.optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  sellerId: ObjectIdStringSchema.optional(),
  priceMinor: z.number().int().optional(),
  currency: CurrencyCodeSchema.optional(),
  researchSessionId: ObjectIdStringSchema.optional(),
})
export type NotificationDataDto = z.infer<typeof NotificationDataSchema>

export const NotificationDeliverySchema = z.object({
  status: DeliveryStatusSchema,
  attempts: z.number().int().min(0),
  lastAttemptAt: IsoDateTimeSchema.optional(),
  sentAt: IsoDateTimeSchema.optional(),
  error: z.string().optional(),
  providerMessageId: z.string().optional(),
})
export type NotificationDeliveryDto = z.infer<
  typeof NotificationDeliverySchema
>

export const NotificationSchema = z.object({
  id: ObjectIdStringSchema,
  userId: z.string().min(1),
  type: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  dedupeKey: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
  data: NotificationDataSchema,
  delivery: NotificationDeliverySchema,
  readAt: IsoDateTimeSchema.optional(),
  createdAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
})
export type NotificationDto = z.infer<typeof NotificationSchema>

export const ListNotificationsQuerySchema = CursorPaginationQuerySchema.extend({
  unreadOnly: z.coerce.boolean().optional(),
})
export type ListNotificationsQueryDto = z.infer<
  typeof ListNotificationsQuerySchema
>

export const NotificationListResponseSchema =
  createCursorPaginatedSchema(NotificationSchema)
export type NotificationListResponseDto = z.infer<
  typeof NotificationListResponseSchema
>

export const UnreadCountResponseSchema = z.object({
  unreadCount: z.number().int().min(0),
})
export type UnreadCountResponseDto = z.infer<typeof UnreadCountResponseSchema>

export const PushSubscriptionKeysSchema = z.object({
  p256dh: z.string().min(1).max(512),
  auth: z.string().min(1).max(256),
})
export type PushSubscriptionKeysDto = z.infer<
  typeof PushSubscriptionKeysSchema
>

export const PushSubscriptionCreateSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: PushSubscriptionKeysSchema,
})
export type PushSubscriptionCreateDto = z.infer<
  typeof PushSubscriptionCreateSchema
>

export const PushSubscriptionSchema = z.object({
  id: ObjectIdStringSchema,
  userId: z.string().min(1),
  endpoint: z.string().url().max(2048),
  createdAt: IsoDateTimeSchema,
})
export type PushSubscriptionDto = z.infer<typeof PushSubscriptionSchema>

export const PushSubscriptionListResponseSchema = z.object({
  items: z.array(PushSubscriptionSchema).max(50),
})
export type PushSubscriptionListResponseDto = z.infer<
  typeof PushSubscriptionListResponseSchema
>

export const VapidPublicKeyResponseSchema = z.object({
  configured: z.boolean(),
  publicKey: z.string().min(1).nullable(),
})
export type VapidPublicKeyResponseDto = z.infer<
  typeof VapidPublicKeyResponseSchema
>
