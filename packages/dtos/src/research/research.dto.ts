import { z } from "zod"

import { ModelInfoSchema } from "../ai/model-info.dto.js"
import {
  ParsedPrioritySchema,
  ParsedRequirementSchema,
} from "../ai/query-parser.dto.js"
import {
  ProductFitSchema,
  ReportSectionDraftSchema,
  SynthesizedClaimSchema,
} from "../ai/research-synthesizer.dto.js"
import { ClaimKindSchema, IngestionErrorCodeSchema } from "../enums.js"
import { createCursorPaginatedSchema } from "../pagination.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
} from "../primitives.js"
import {
  MessageRoleSchema,
  QueryInputTypeSchema,
  ReportVerdictSchema,
  ResearchModeSchema,
  ResearchStageSchema,
  ResearchStatusSchema,
  StageStatusSchema,
} from "./research.enums.js"

export const IdempotencyKeyHeaderSchema = z.string().trim().min(1).max(128)
export type IdempotencyKeyHeaderDto = z.infer<typeof IdempotencyKeyHeaderSchema>

export const ShareTokenParamSchema = z.string().trim().min(1).max(128)
export type ShareTokenParamDto = z.infer<typeof ShareTokenParamSchema>

export const CreateResearchSchema = z.object({
  rawInput: z.string().trim().min(1).max(2000),
  inputType: QueryInputTypeSchema,
  mode: ResearchModeSchema,
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
  productIds: z.array(ObjectIdStringSchema).max(20).optional(),
  variantIds: z.array(ObjectIdStringSchema).max(20).optional(),
  requirements: z.array(ParsedRequirementSchema).max(20).optional(),
})
export type CreateResearchDto = z.infer<typeof CreateResearchSchema>

export const CreateResearchMessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
  productIds: z.array(ObjectIdStringSchema).max(20).optional(),
  variantIds: z.array(ObjectIdStringSchema).max(20).optional(),
})
export type CreateResearchMessageDto = z.infer<
  typeof CreateResearchMessageSchema
>

export const ClarificationQuestionSchema = z.object({
  key: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).max(6).default([]),
  answer: z.string().max(200).optional(),
})
export type ClarificationQuestionDto = z.infer<
  typeof ClarificationQuestionSchema
>

export const CreateResearchResponseSchema = z.object({
  id: ObjectIdStringSchema,
  status: ResearchStatusSchema.optional(),
  clarifications: z.array(ClarificationQuestionSchema).max(3).optional(),
})
export type CreateResearchResponseDto = z.infer<
  typeof CreateResearchResponseSchema
>

export const ClarificationAnswersSchema = z.record(
  z.string(),
  z.string().max(200),
)
export type ClarificationAnswersDto = z.infer<typeof ClarificationAnswersSchema>

export const SubmitClarificationSchema = z.object({
  answers: ClarificationAnswersSchema.optional(),
  skip: z.boolean().default(false),
})
export type SubmitClarificationDto = z.infer<typeof SubmitClarificationSchema>

export const ResearchBudgetSchema = z.object({
  minMinor: z.number().int().nonnegative().optional(),
  maxMinor: z.number().int().nonnegative().optional(),
  currency: CurrencyCodeSchema,
})
export type ResearchBudgetDto = z.infer<typeof ResearchBudgetSchema>

export const ResearchSessionIntentSchema = z.object({
  categoryId: ObjectIdStringSchema.optional(),
  categoryText: z.string().min(1).nullable().optional(),
  brandIds: z.array(ObjectIdStringSchema).max(20).default([]),
  brandNames: z.array(z.string().min(1)).max(20).default([]),
  productIds: z.array(ObjectIdStringSchema).max(20).default([]),
  productNames: z.array(z.string().min(1)).max(20).default([]),
  variantIds: z.array(ObjectIdStringSchema).max(20).default([]),
  budget: ResearchBudgetSchema.optional(),
  country: CountryCodeSchema,
  usage: z.array(z.string().min(1)).max(20).default([]),
  requirements: z.array(ParsedRequirementSchema).max(20).default([]),
  priorities: z.array(ParsedPrioritySchema).max(20).default([]),
  parsedBy: ModelInfoSchema,
  parseConfidence: z.number().min(0).max(1),
})
export type ResearchSessionIntentDto = z.infer<
  typeof ResearchSessionIntentSchema
>

export const ResearchStageErrorSchema = z.object({
  code: IngestionErrorCodeSchema,
  message: z.string().min(1).max(500),
})
export type ResearchStageErrorDto = z.infer<typeof ResearchStageErrorSchema>

export const ResearchStageCountsSchema = z.record(
  z.string(),
  z.number().int().nonnegative(),
)
export type ResearchStageCountsDto = z.infer<typeof ResearchStageCountsSchema>

export const ResearchStageStateSchema = z.object({
  key: ResearchStageSchema,
  status: StageStatusSchema,
  startedAt: IsoDateTimeSchema.optional(),
  finishedAt: IsoDateTimeSchema.optional(),
  counts: ResearchStageCountsSchema.optional(),
  error: ResearchStageErrorSchema.optional(),
})
export type ResearchStageStateDto = z.infer<typeof ResearchStageStateSchema>

export const ResearchFailureSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
})
export type ResearchFailureDto = z.infer<typeof ResearchFailureSchema>

export const ResearchSessionSchema = z.object({
  id: ObjectIdStringSchema,
  userId: z.string().min(1),
  mode: ResearchModeSchema,
  inputType: QueryInputTypeSchema,
  rawInput: z.string().min(1).max(2000),
  isShared: z.boolean(),
  shareToken: z.string().min(1).optional(),
  intent: ResearchSessionIntentSchema,
  status: ResearchStatusSchema,
  clarifications: z.array(ClarificationQuestionSchema).max(3).optional(),
  stages: z.array(ResearchStageStateSchema).max(15),
  productIds: z.array(ObjectIdStringSchema).max(20),
  reportId: ObjectIdStringSchema.optional(),
  failure: ResearchFailureSchema.optional(),
  startedAt: IsoDateTimeSchema.optional(),
  completedAt: IsoDateTimeSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type ResearchSessionDto = z.infer<typeof ResearchSessionSchema>

export const PaginatedResearchSessionsSchema =
  createCursorPaginatedSchema(ResearchSessionSchema)
export type PaginatedResearchSessionsDto = z.infer<
  typeof PaginatedResearchSessionsSchema
>

export const ReportPriceSnapshotItemSchema = z.object({
  variantId: ObjectIdStringSchema,
  listingId: ObjectIdStringSchema,
  sellerId: ObjectIdStringSchema,
  priceMinor: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema,
  observedAt: IsoDateTimeSchema,
})
export type ReportPriceSnapshotItemDto = z.infer<
  typeof ReportPriceSnapshotItemSchema
>

export const ReportSourceCitationSchema = z.object({
  evidenceId: ObjectIdStringSchema,
  sourceId: ObjectIdStringSchema,
  sourceName: z.string().min(1),
  sourceDomain: z.string().min(1),
  url: z.string().url(),
  claim: z.string().min(1).max(500),
  claimKind: ClaimKindSchema,
  confidence: z.number().min(0).max(1),
  observedAt: IsoDateTimeSchema,
})
export type ReportSourceCitationDto = z.infer<typeof ReportSourceCitationSchema>

export const ResearchReportSchema = z.object({
  id: ObjectIdStringSchema,
  sessionId: ObjectIdStringSchema,
  userId: z.string().min(1),
  schemaVersion: z.number().int().min(1),
  verdict: ReportVerdictSchema,
  sections: z.array(ReportSectionDraftSchema).max(20),
  fit: z.array(ProductFitSchema).max(10).default([]),
  priceSnapshot: z.array(ReportPriceSnapshotItemSchema).max(50),
  sources: z.array(ReportSourceCitationSchema).max(200).default([]),
  dataSnapshotAt: IsoDateTimeSchema,
  staleAfter: IsoDateTimeSchema,
  modelInfo: ModelInfoSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})
export type ResearchReportDto = z.infer<typeof ResearchReportSchema>

export const ResearchMessageSchema = z.object({
  id: ObjectIdStringSchema,
  sessionId: ObjectIdStringSchema,
  userId: z.string().min(1),
  role: MessageRoleSchema,
  content: z.string().min(1).max(4000),
  evidenceIds: z.array(ObjectIdStringSchema).max(20),
  modelInfo: ModelInfoSchema.optional(),
  createdAt: IsoDateTimeSchema,
})
export type ResearchMessageDto = z.infer<typeof ResearchMessageSchema>

export const PaginatedResearchMessagesSchema =
  createCursorPaginatedSchema(ResearchMessageSchema)
export type PaginatedResearchMessagesDto = z.infer<
  typeof PaginatedResearchMessagesSchema
>

export const PostResearchMessageResponseSchema = z.object({
  userMessage: ResearchMessageSchema,
  assistantMessage: ResearchMessageSchema,
  answer: z.string().min(1),
  evidenceIds: z.array(ObjectIdStringSchema).max(20),
  claims: z.array(SynthesizedClaimSchema).max(20),
})
export type PostResearchMessageResponseDto = z.infer<
  typeof PostResearchMessageResponseSchema
>

export const ShareResearchResponseSchema = z.object({
  shareToken: z.string().min(1),
})
export type ShareResearchResponseDto = z.infer<
  typeof ShareResearchResponseSchema
>
