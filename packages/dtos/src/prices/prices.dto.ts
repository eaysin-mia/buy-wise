import { z } from "zod"

import {
  AvailabilitySchema,
  ConditionSchema,
  PriceStatusSchema,
} from "../enums.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
} from "../primitives.js"

export const PriceObservationSchema = z.object({
  id: ObjectIdStringSchema,
  listingId: ObjectIdStringSchema,
  observedAt: IsoDateTimeSchema,
  priceMinor: z.number().int().optional(),
  listPriceMinor: z.number().int().optional(),
  shippingMinor: z.number().int().optional(),
  availability: AvailabilitySchema,
  taxIncluded: z.boolean().optional(),
  currency: CurrencyCodeSchema,
  isOutlier: z.boolean(),
  outlierReason: z.string().max(120).optional(),
  runId: ObjectIdStringSchema.optional(),
})
export type PriceObservationDto = z.infer<typeof PriceObservationSchema>

export const PriceDailySchema = z.object({
  id: ObjectIdStringSchema,
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  condition: ConditionSchema,
  date: IsoDateTimeSchema,
  minPriceMinor: z.number().int().nonnegative(),
  maxPriceMinor: z.number().int().nonnegative(),
  medianPriceMinor: z.number().int().nonnegative(),
  avgPriceMinor: z.number().int().nonnegative(),
  minTotalMinor: z.number().int().nonnegative().optional(),
  offerCount: z.number().int().min(0),
  inStockOfferCount: z.number().int().min(0),
  lowestListingId: ObjectIdStringSchema,
  lowestSellerId: ObjectIdStringSchema,
  observationCount: z.number().int().min(0),
  computedAt: IsoDateTimeSchema,
})
export type PriceDailyDto = z.infer<typeof PriceDailySchema>

export const PriceWindowStatsSchema = z.object({
  minMinor: z.number().int().nonnegative(),
  maxMinor: z.number().int().nonnegative(),
  avgMinor: z.number().int().nonnegative(),
  medianMinor: z.number().int().nonnegative(),
  daysWithData: z.number().int().min(0),
})
export type PriceWindowStatsDto = z.infer<typeof PriceWindowStatsSchema>

export const CurrentLowestPriceSchema = z.object({
  priceMinor: z.number().int().nonnegative(),
  totalMinor: z.number().int().nonnegative().optional(),
  listingId: ObjectIdStringSchema,
  sellerId: ObjectIdStringSchema,
  observedAt: IsoDateTimeSchema,
})
export type CurrentLowestPriceDto = z.infer<typeof CurrentLowestPriceSchema>

export const VariantPriceSummarySchema = z.object({
  id: ObjectIdStringSchema,
  variantId: ObjectIdStringSchema,
  productId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  condition: ConditionSchema,
  currentLowest: CurrentLowestPriceSchema.optional(),
  offerCount: z.number().int().min(0),
  inStockOfferCount: z.number().int().min(0),
  allTime: z.object({
    lowestMinor: z.number().int().nonnegative().optional(),
    lowestAt: IsoDateTimeSchema.optional(),
    highestMinor: z.number().int().nonnegative().optional(),
    highestAt: IsoDateTimeSchema.optional(),
  }),
  windows: z.object({
    d30: PriceWindowStatsSchema.optional(),
    d90: PriceWindowStatsSchema.optional(),
    d365: PriceWindowStatsSchema.optional(),
  }),
  changePct: z.object({
    d7: z.number().optional(),
    d30: z.number().optional(),
    d90: z.number().optional(),
  }),
  status: PriceStatusSchema,
  historyDays: z.number().int().min(0),
  firstObservedAt: IsoDateTimeSchema.optional(),
  lastObservedAt: IsoDateTimeSchema.optional(),
  computedAt: IsoDateTimeSchema,
})
export type VariantPriceSummaryDto = z.infer<typeof VariantPriceSummarySchema>

export const PriceSummaryQuerySchema = z.object({
  variantId: ObjectIdStringSchema.optional(),
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
  condition: ConditionSchema.default("NEW"),
})
export type PriceSummaryQueryDto = z.infer<typeof PriceSummaryQuerySchema>

export const PriceHistoryRangeSchema = z.enum(["30d", "90d", "365d", "all"])
export type PriceHistoryRange = z.infer<typeof PriceHistoryRangeSchema>

export const PriceHistoryQuerySchema = z.object({
  variantId: ObjectIdStringSchema.optional(),
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
  condition: ConditionSchema.default("NEW"),
  range: PriceHistoryRangeSchema.default("90d"),
})
export type PriceHistoryQueryDto = z.infer<typeof PriceHistoryQuerySchema>

export const PriceHistoryResponseSchema = z.object({
  variantId: ObjectIdStringSchema,
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  condition: ConditionSchema,
  range: PriceHistoryRangeSchema,
  points: z.array(PriceDailySchema).max(3650),
})
export type PriceHistoryResponseDto = z.infer<typeof PriceHistoryResponseSchema>
