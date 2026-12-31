import { z } from "zod"

import {
  EvidenceSubjectSchema,
  ImageRightsSchema,
  ImportChannelSchema,
  IngestionErrorCodeSchema,
  IngestionMethodSchema,
  JobStatusSchema,
  JobTypeSchema,
  RunKindSchema,
  RunStatusSchema,
  RunTriggerSchema,
  SourceCapabilitySchema,
  SourceMonetizationSchema,
  SourceStatusSchema,
  SourceTypeSchema,
  AvailabilitySchema,
  ConditionSchema,
  IdentifierFormatSchema,
  IdentifierTypeSchema,
} from "../enums.js"
import {
  createCursorPaginatedSchema,
  CursorPaginationQuerySchema,
} from "../pagination.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
  SlugSchema,
} from "../primitives.js"

export const SourcePolicySchema = z.object({
  respectsRobotsTxt: z.boolean().default(true),
  rateLimitPerMinute: z.number().int().min(1).max(600).default(30),
  termsUrl: z.string().url().optional(),
  storeFullText: z.boolean().default(false),
  maxExcerptChars: z.number().int().min(100).max(1000).default(500),
  imageRights: ImageRightsSchema.default("LINK_ONLY"),
})
export type SourcePolicyDto = z.infer<typeof SourcePolicySchema>

export const SourceAffiliateSchema = z.object({
  enabled: z.boolean().default(false),
  programId: z.string().max(120).optional(),
  linkTemplate: z.string().max(500).optional(),
  disclosureText: z.string().max(300).optional(),
})
export type SourceAffiliateDto = z.infer<typeof SourceAffiliateSchema>

export const SourceHealthSchema = z.object({
  consecutiveFailures: z.number().int().min(0).default(0),
  lastSuccessAt: IsoDateTimeSchema.optional(),
  lastFailureAt: IsoDateTimeSchema.optional(),
  lastError: z.string().max(500).optional(),
})
export type SourceHealthDto = z.infer<typeof SourceHealthSchema>

export const SourceTrustSchema = z
  .partialRecord(EvidenceSubjectSchema, z.number().min(0).max(1))
  .default({})
export type SourceTrustDto = z.infer<typeof SourceTrustSchema>

export const SourceSchema = z.object({
  id: ObjectIdStringSchema,
  key: SlugSchema,
  name: z.string().min(1).max(120),
  type: SourceTypeSchema,
  domain: z.string().min(1).max(200),
  baseUrl: z.string().url(),
  countries: z.array(CountryCodeSchema).max(50),
  ingestion: IngestionMethodSchema,
  adapterKey: z.string().min(1).max(80),
  capabilities: z.array(SourceCapabilitySchema).max(10),
  trust: SourceTrustSchema,
  policy: SourcePolicySchema,
  affiliate: SourceAffiliateSchema,
  monetization: SourceMonetizationSchema.optional(),
  health: SourceHealthSchema,
  status: SourceStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type SourceDto = z.infer<typeof SourceSchema>

export const CreateSourceSchema = z.object({
  key: SlugSchema,
  name: z.string().trim().min(1).max(120),
  type: SourceTypeSchema,
  domain: z.string().trim().min(1).max(200).toLowerCase(),
  baseUrl: z.string().url(),
  countries: z.array(CountryCodeSchema).max(50).default([]),
  ingestion: IngestionMethodSchema,
  adapterKey: z.string().trim().min(1).max(80),
  capabilities: z.array(SourceCapabilitySchema).min(1).max(10),
  trust: SourceTrustSchema.optional(),
  policy: SourcePolicySchema.optional(),
  affiliate: SourceAffiliateSchema.optional(),
  monetization: SourceMonetizationSchema.optional(),
  status: SourceStatusSchema.default("ACTIVE"),
})
export type CreateSourceDto = z.infer<typeof CreateSourceSchema>

export const UpdateSourceSchema = CreateSourceSchema.omit({
  key: true,
}).partial()
export type UpdateSourceDto = z.infer<typeof UpdateSourceSchema>

export const SourceQuerySchema = CursorPaginationQuerySchema.extend({
  type: SourceTypeSchema.optional(),
  status: SourceStatusSchema.optional(),
  country: CountryCodeSchema.optional(),
})
export type SourceQueryDto = z.infer<typeof SourceQuerySchema>

export const PaginatedSourcesSchema = createCursorPaginatedSchema(SourceSchema)
export type PaginatedSourcesDto = z.infer<typeof PaginatedSourcesSchema>

export const IngestionRunCountsSchema = z.object({
  fetched: z.number().int().min(0).default(0),
  parsed: z.number().int().min(0).default(0),
  created: z.number().int().min(0).default(0),
  updated: z.number().int().min(0).default(0),
  unchanged: z.number().int().min(0).default(0),
  rejected: z.number().int().min(0).default(0),
  failed: z.number().int().min(0).default(0),
})
export type IngestionRunCountsDto = z.infer<typeof IngestionRunCountsSchema>

export const IngestionErrorSchema = z.object({
  code: IngestionErrorCodeSchema,
  message: z.string().min(1).max(500),
  url: z.string().url().optional(),
})
export type IngestionErrorDto = z.infer<typeof IngestionErrorSchema>

export const IngestionRunTargetSchema = z.object({
  productId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  query: z.string().max(300).optional(),
})
export type IngestionRunTargetDto = z.infer<typeof IngestionRunTargetSchema>

export const IngestionRunSchema = z.object({
  id: ObjectIdStringSchema,
  sourceId: ObjectIdStringSchema,
  kind: RunKindSchema,
  trigger: RunTriggerSchema,
  target: IngestionRunTargetSchema,
  status: RunStatusSchema,
  counts: IngestionRunCountsSchema,
  errors: z.array(IngestionErrorSchema).max(20),
  durationMs: z.number().int().min(0).optional(),
  startedAt: IsoDateTimeSchema.optional(),
  finishedAt: IsoDateTimeSchema.optional(),
  createdAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
})
export type IngestionRunDto = z.infer<typeof IngestionRunSchema>

export const IngestionRunQuerySchema = CursorPaginationQuerySchema.extend({
  sourceId: ObjectIdStringSchema.optional(),
  status: RunStatusSchema.optional(),
  kind: RunKindSchema.optional(),
})
export type IngestionRunQueryDto = z.infer<typeof IngestionRunQuerySchema>

export const PaginatedIngestionRunsSchema =
  createCursorPaginatedSchema(IngestionRunSchema)
export type PaginatedIngestionRunsDto = z.infer<
  typeof PaginatedIngestionRunsSchema
>

export const PublicSourceSchema = z.object({
  id: ObjectIdStringSchema,
  key: SlugSchema,
  name: z.string().min(1).max(120),
  type: SourceTypeSchema,
  domain: z.string().min(1).max(200),
  baseUrl: z.string().url(),
  countries: z.array(CountryCodeSchema).max(50),
  capabilities: z.array(SourceCapabilitySchema).max(10),
  status: SourceStatusSchema,
})
export type PublicSourceDto = z.infer<typeof PublicSourceSchema>

export const PaginatedPublicSourcesSchema =
  createCursorPaginatedSchema(PublicSourceSchema)
export type PaginatedPublicSourcesDto = z.infer<
  typeof PaginatedPublicSourcesSchema
>

export const TriggerSourceRunSchema = z.object({
  kind: RunKindSchema.default("SEARCH"),
  productId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  query: z.string().trim().min(1).max(300).optional(),
  url: z.string().url().optional(),
})
export type TriggerSourceRunDto = z.infer<typeof TriggerSourceRunSchema>

export const TriggerSourceRunResponseSchema = z.object({
  jobId: ObjectIdStringSchema,
  sourceId: ObjectIdStringSchema,
  status: JobStatusSchema,
})
export type TriggerSourceRunResponseDto = z.infer<
  typeof TriggerSourceRunResponseSchema
>

export const DailyPriceRollupResultSchema = z.object({
  variantsProcessed: z.number().int().min(0),
  durationMs: z.number().int().min(0).optional(),
  outcome: z.enum(["SUCCESS", "NO_WORK", "PARTIAL", "FAILURE", "SKIPPED"]).optional(),
  retryCount: z.number().int().min(0).optional(),
  skipped: z.number().int().min(0).optional(),
  requestId: z.string().min(1).max(200).optional(),
})
export type DailyPriceRollupResultDto = z.infer<
  typeof DailyPriceRollupResultSchema
>

export const InternalTickResultSchema = z.object({
  reclaimed: z.number().int().min(0),
  reapedSessions: z.number().int().min(0),
  processed: z.number().int().min(0),
  failed: z.number().int().min(0),
  durationMs: z.number().int().min(0),
  outcome: z.enum(["SUCCESS", "NO_WORK", "PARTIAL", "FAILURE", "SKIPPED"]),
  retryCount: z.number().int().min(0),
  skipped: z.number().int().min(0),
  requestId: z.string().min(1).max(200).optional(),
})
export type InternalTickResultDto = z.infer<typeof InternalTickResultSchema>

export const JobPayloadSchema = z.object({
  sourceId: ObjectIdStringSchema.optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  researchSessionId: ObjectIdStringSchema.optional(),
  url: z.string().url().optional(),
  query: z.string().max(300).optional(),
  trigger: RunTriggerSchema.optional(),
  kind: RunKindSchema.optional(),
})
export type JobPayloadDto = z.infer<typeof JobPayloadSchema>

export const JobSchema = z.object({
  id: ObjectIdStringSchema,
  type: JobTypeSchema,
  payload: JobPayloadSchema,
  status: JobStatusSchema,
  isLive: z.boolean(),
  runAt: IsoDateTimeSchema,
  attempts: z.number().int().min(0),
  maxAttempts: z.number().int().min(1),
  lockedBy: z.string().max(120).optional(),
  lockedUntil: IsoDateTimeSchema.optional(),
  dedupeKey: z.string().max(300).optional(),
  lastError: z.string().max(1000).optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  expiresAt: IsoDateTimeSchema,
})
export type JobDto = z.infer<typeof JobSchema>

export const PageSnapshotSchema = z.object({
  contentHash: z.string().length(64),
  fetchedAt: IsoDateTimeSchema,
  finalUrl: z.string().url(),
})
export type PageSnapshotDto = z.infer<typeof PageSnapshotSchema>

export const ParsedIdentifierSchema = z.object({
  type: IdentifierTypeSchema,
  value: z.string().trim().min(1).max(120),
  originalFormat: IdentifierFormatSchema.optional(),
})
export type ParsedIdentifierDto = z.infer<typeof ParsedIdentifierSchema>

export const ParsedPageOfferSchema = z.object({
  sourceId: ObjectIdStringSchema,
  url: z.string().url(),
  canonicalUrl: z.string().url(),
  title: z.string().trim().min(1).max(400),
  brandName: z.string().trim().min(1).max(120).optional(),
  modelNumber: z.string().trim().min(1).max(80).optional(),
  sku: z.string().trim().min(1).max(120).optional(),
  identifiers: z.array(ParsedIdentifierSchema).max(10).default([]),
  attributes: z.record(z.string().max(60), z.string().max(200)).default({}),
  sellerName: z.string().trim().min(1).max(160),
  sellerUrl: z.string().url().optional(),
  condition: ConditionSchema.default("NEW"),
  channel: ImportChannelSchema.optional(),
  statedUpdatedAt: IsoDateTimeSchema.optional(),
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  priceMinor: z.number().int().nonnegative().optional(),
  listPriceMinor: z.number().int().nonnegative().optional(),
  shippingMinor: z.number().int().nonnegative().optional(),
  availability: AvailabilitySchema.default("UNKNOWN"),
  imageUrls: z.array(z.string().url()).max(12).default([]),
  specs: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(80),
        rawText: z.string().trim().min(1).max(300),
      })
    )
    .max(50)
    .default([]),
  snapshot: PageSnapshotSchema,
})
export type ParsedPageOfferDto = z.infer<typeof ParsedPageOfferSchema>
