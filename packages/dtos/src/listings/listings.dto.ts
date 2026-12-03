import { z } from "zod"

import {
  AvailabilitySchema,
  ConditionSchema,
  FlagSeveritySchema,
  ImportChannelSchema,
  ListingFlagSchema,
  ListingStatusSchema,
  MatchMethodSchema,
  MatchResultSchema,
  MatchStateSchema,
  RecordStatusSchema,
  SellerTypeSchema,
  WarrantyProviderSchema,
} from "../enums.js"
import { createCursorPaginatedSchema, CursorPaginationQuerySchema } from "../pagination.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
  SlugSchema,
} from "../primitives.js"

export const SellerTrustSchema = z.object({
  rating: z.number().min(0).max(5).optional(),
  ratingCount: z.number().int().min(0).optional(),
  isPlatformVerified: z.boolean().optional(),
  observedAt: IsoDateTimeSchema.optional(),
})
export type SellerTrustDto = z.infer<typeof SellerTrustSchema>

export const SellerSchema = z.object({
  id: ObjectIdStringSchema,
  name: z.string().min(1).max(160),
  normalizedName: z.string().min(1).max(160),
  slug: SlugSchema,
  type: SellerTypeSchema,
  sourceId: ObjectIdStringSchema,
  externalId: z.string().max(120).optional(),
  domain: z.string().max(200).optional(),
  url: z.string().url().optional(),
  countries: z.array(CountryCodeSchema).max(50),
  authorizedForBrandIds: z.array(ObjectIdStringSchema).max(100),
  trust: SellerTrustSchema,
  status: RecordStatusSchema,
  mergedIntoId: ObjectIdStringSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type SellerDto = z.infer<typeof SellerSchema>

export const CreateSellerSchema = z.object({
  name: z.string().trim().min(1).max(160),
  slug: SlugSchema,
  type: SellerTypeSchema,
  sourceId: ObjectIdStringSchema,
  externalId: z.string().trim().min(1).max(120).optional(),
  domain: z.string().trim().max(200).toLowerCase().optional(),
  url: z.string().url().optional(),
  countries: z.array(CountryCodeSchema).max(50).default([]),
  authorizedForBrandIds: z.array(ObjectIdStringSchema).max(100).default([]),
  trust: SellerTrustSchema.optional(),
  status: RecordStatusSchema.default("ACTIVE"),
})
export type CreateSellerDto = z.infer<typeof CreateSellerSchema>

export const ListingMatchSchema = z.object({
  result: MatchResultSchema,
  state: MatchStateSchema,
  method: MatchMethodSchema,
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string().max(200)).max(20),
  candidateVariantIds: z.array(ObjectIdStringSchema).max(10).optional(),
  decidedBy: z.string().max(120).optional(),
  decidedAt: IsoDateTimeSchema.optional(),
})
export type ListingMatchDto = z.infer<typeof ListingMatchSchema>

export const ListingCurrentPriceSchema = z.object({
  priceMinor: z.number().int().nonnegative().optional(),
  listPriceMinor: z.number().int().nonnegative().optional(),
  shippingMinor: z.number().int().nonnegative().optional(),
  estimatedTotalMinor: z.number().int().nonnegative().optional(),
  taxIncluded: z.boolean().optional(),
  availability: AvailabilitySchema,
  lastChangedAt: IsoDateTimeSchema,
  capturedAtKnown: z.boolean().optional(),
  statedUpdatedAt: IsoDateTimeSchema.optional(),
})
export type ListingCurrentPriceDto = z.infer<typeof ListingCurrentPriceSchema>

export const ListingWarrantySchema = z.object({
  provider: WarrantyProviderSchema,
  months: z.number().int().min(0).max(240).optional(),
  notes: z.string().max(300).optional(),
})
export type ListingWarrantyDto = z.infer<typeof ListingWarrantySchema>

export const ListingReturnPolicySchema = z.object({
  returnable: z.boolean().optional(),
  windowDays: z.number().int().min(0).max(365).optional(),
  notes: z.string().max(300).optional(),
})
export type ListingReturnPolicyDto = z.infer<typeof ListingReturnPolicySchema>

export const ListingFlagItemSchema = z.object({
  code: ListingFlagSchema,
  severity: FlagSeveritySchema,
  detail: z.string().max(300).optional(),
  detectedAt: IsoDateTimeSchema,
  evidenceId: ObjectIdStringSchema.optional(),
})
export type ListingFlagItemDto = z.infer<typeof ListingFlagItemSchema>

export const ListingSchema = z.object({
  id: ObjectIdStringSchema,
  listingKey: z.string().min(1).max(400),
  sourceId: ObjectIdStringSchema,
  sellerId: ObjectIdStringSchema,
  externalId: z.string().max(120).optional(),
  url: z.string().url(),
  canonicalUrl: z.string().url(),
  outboundUrl: z.string().url().optional(),
  isAffiliate: z.boolean(),
  title: z.string().min(1).max(400),
  rawAttributes: z.record(z.string().max(60), z.string().max(200)).optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  match: ListingMatchSchema,
  condition: ConditionSchema,
  channel: ImportChannelSchema.optional(),
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  current: ListingCurrentPriceSchema,
  warranty: ListingWarrantySchema.optional(),
  returnPolicy: ListingReturnPolicySchema.optional(),
  flags: z.array(ListingFlagItemSchema).max(10),
  status: ListingStatusSchema,
  firstSeenAt: IsoDateTimeSchema,
  lastCheckedAt: IsoDateTimeSchema,
  lastSeenAt: IsoDateTimeSchema,
  nextCheckAt: IsoDateTimeSchema,
  failCount: z.number().int().min(0),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type ListingDto = z.infer<typeof ListingSchema>

export const PublicListingItemSchema = ListingSchema.extend({
  outPath: z.string().min(1),
  savingsVsNewMinor: z.number().int().optional(),
})
export type PublicListingItemDto = z.infer<typeof PublicListingItemSchema>

export const ListingConditionFilterSchema = z.enum([
  "NEW",
  "OPEN_BOX",
  "REFURBISHED",
  "USED",
  "NON_NEW",
])
export type ListingConditionFilter = z.infer<typeof ListingConditionFilterSchema>

export const ListingSortSchema = z.enum(["price", "total", "seller"])
export type ListingSort = z.infer<typeof ListingSortSchema>

export const ProductListingsQuerySchema = z.object({
  variantId: ObjectIdStringSchema.optional(),
  condition: ListingConditionFilterSchema.optional(),
  sellerType: SellerTypeSchema.optional(),
  country: CountryCodeSchema.optional(),
  sort: ListingSortSchema.default("price"),
})
export type ProductListingsQueryDto = z.infer<typeof ProductListingsQuerySchema>

export const AdminListingQuerySchema = CursorPaginationQuerySchema.extend({
  matchState: MatchStateSchema.default("NEEDS_REVIEW"),
  status: ListingStatusSchema.optional(),
})
export type AdminListingQueryDto = z.infer<typeof AdminListingQuerySchema>

export const PaginatedListingsSchema = createCursorPaginatedSchema(ListingSchema)
export type PaginatedListingsDto = z.infer<typeof PaginatedListingsSchema>

export const RematchListingSchema = z.object({
  variantId: ObjectIdStringSchema,
})
export type RematchListingDto = z.infer<typeof RematchListingSchema>

export const RejectListingSchema = z.object({
  reason: z.string().trim().max(300).optional(),
})
export type RejectListingDto = z.infer<typeof RejectListingSchema>
