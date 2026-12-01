import { z } from "zod"

import {
  EvidenceStatusSchema,
  EvidenceSubjectSchema,
  ExtractionMethodSchema,
  SourceTypeSchema,
  SpecValueTypeSchema,
} from "../enums.js"
import { createCursorPaginatedSchema, CursorPaginationQuerySchema } from "../pagination.dto.js"
import { IsoDateTimeSchema, ObjectIdStringSchema } from "../primitives.js"
import { ClaimKindSchema } from "./evidence.enums.js"

// Lightweight evidence summary used by EvidenceGate
export const EvidenceRecordSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  url: z.string().url().optional(),
  observedAt: z.string().datetime(),
  claim: z.string().min(1),
  claimKind: ClaimKindSchema,
  confidence: z.number().min(0).max(1),
})
export type EvidenceRecordDto = z.infer<typeof EvidenceRecordSchema>

export const EvidenceValueSchema = z.object({
  type: SpecValueTypeSchema,
  number: z.number().optional(),
  text: z.string().max(300).optional(),
  bool: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().max(40).optional(),
  rawText: z.string().min(1).max(300),
  normalizedNumber: z.number().optional(),
  normalizedUnit: z.string().max(40).optional(),
})
export type EvidenceValueDto = z.infer<typeof EvidenceValueSchema>

export const EvidenceSnapshotSchema = z.object({
  storageKey: z.string().max(300).optional(),
  contentHash: z.string().min(1).max(128),
  fetchedAt: IsoDateTimeSchema,
})
export type EvidenceSnapshotDto = z.infer<typeof EvidenceSnapshotSchema>

export const EvidenceModelInfoSchema = z.object({
  provider: z.string().min(1).max(60),
  model: z.string().min(1).max(120),
  promptVersion: z.string().max(40).optional(),
})
export type EvidenceModelInfoDto = z.infer<typeof EvidenceModelInfoSchema>

export const EvidenceSchema = z.object({
  id: ObjectIdStringSchema,
  subject: EvidenceSubjectSchema,
  subjectKey: z.string().max(120).optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  sellerId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  sourceId: ObjectIdStringSchema,
  sourceType: SourceTypeSchema,
  url: z.string().url(),
  title: z.string().max(300).optional(),
  claimKind: ClaimKindSchema,
  claim: z.string().min(1).max(500),
  value: EvidenceValueSchema.optional(),
  context: z.string().max(300).optional(),
  confidence: z.number().min(0).max(1),
  status: EvidenceStatusSchema,
  supersededById: ObjectIdStringSchema.optional(),
  observedAt: IsoDateTimeSchema,
  snapshot: EvidenceSnapshotSchema.optional(),
  extractedBy: ExtractionMethodSchema,
  modelInfo: EvidenceModelInfoSchema.optional(),
  dedupeKey: z.string().min(1).max(128),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type EvidenceDto = z.infer<typeof EvidenceSchema>

export const CreateEvidenceSchema = z.object({
  subject: EvidenceSubjectSchema,
  subjectKey: z.string().trim().min(1).max(120).optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  sellerId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  sourceId: ObjectIdStringSchema,
  sourceType: SourceTypeSchema,
  url: z.string().url(),
  title: z.string().trim().max(300).optional(),
  claimKind: ClaimKindSchema,
  claim: z.string().trim().min(1).max(500),
  value: EvidenceValueSchema.optional(),
  context: z.string().trim().max(300).optional(),
  confidence: z.number().min(0).max(1),
  observedAt: IsoDateTimeSchema.optional(),
  snapshot: EvidenceSnapshotSchema.optional(),
  extractedBy: ExtractionMethodSchema,
  modelInfo: EvidenceModelInfoSchema.optional(),
})
export type CreateEvidenceDto = z.infer<typeof CreateEvidenceSchema>

export const EvidenceQuerySchema = CursorPaginationQuerySchema.extend({
  subject: EvidenceSubjectSchema.optional(),
  subjectKey: z.string().trim().min(1).max(120).optional(),
  claimKind: ClaimKindSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
})
export type EvidenceQueryDto = z.infer<typeof EvidenceQuerySchema>

export const PaginatedEvidenceSchema = createCursorPaginatedSchema(EvidenceSchema)
export type PaginatedEvidenceDto = z.infer<typeof PaginatedEvidenceSchema>

export const RetractEvidenceSchema = z.object({
  reason: z.string().trim().min(1).max(500),
})
export type RetractEvidenceDto = z.infer<typeof RetractEvidenceSchema>

export const ProductSpecsQuerySchema = z.object({
  variantId: ObjectIdStringSchema.optional(),
})
export type ProductSpecsQueryDto = z.infer<typeof ProductSpecsQuerySchema>
