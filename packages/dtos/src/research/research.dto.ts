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
import {
  AlertTypeSchema,
  ClaimKindSchema,
  ImportanceLevelSchema,
  IngestionErrorCodeSchema,
  NotificationChannelSchema,
  PremiumPreferenceSchema,
  SourceMonetizationSchema,
} from "../enums.js"
import { createCursorPaginatedSchema } from "../pagination.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
} from "../primitives.js"
import {
  FeedbackActionSchema,
  MessageRoleSchema,
  NoticeCodeSchema,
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

export const UpdateResearchSchema = z.object({
  title: z.string().trim().min(1).max(200),
})
export type UpdateResearchDto = z.infer<typeof UpdateResearchSchema>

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

export const ResearchFeedbackSchema = z.object({
  productId: ObjectIdStringSchema,
  action: FeedbackActionSchema,
  createdAt: IsoDateTimeSchema,
})
export type ResearchFeedbackDto = z.infer<typeof ResearchFeedbackSchema>

export const SubmitResearchFeedbackSchema = z.object({
  productId: ObjectIdStringSchema,
  action: FeedbackActionSchema,
})
export type SubmitResearchFeedbackDto = z.infer<
  typeof SubmitResearchFeedbackSchema
>

export const ReportNoticeSchema = z.object({
  code: NoticeCodeSchema,
  message: z.string().min(1).max(400).optional(),
})
export type ReportNoticeDto = z.infer<typeof ReportNoticeSchema>

export const ReportBlockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("verdict"),
    verdict: ReportVerdictSchema,
    headline: SynthesizedClaimSchema,
    condition: SynthesizedClaimSchema.optional(),
    reasons: z.array(SynthesizedClaimSchema).max(10).default([]),
    tradeoffs: z.array(SynthesizedClaimSchema).max(10).default([]),
  }),
  z.object({
    type: z.literal("notice"),
    code: NoticeCodeSchema,
    message: z.string().min(1).max(400).optional(),
  }),
  z.object({
    type: z.literal("summary"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("price"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("sellers"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("specs"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("conflict"),
    label: z.string().min(1).max(120),
    claimed: z.string().min(1).max(200),
    measured: z.string().min(1).max(200),
    evidenceIds: z.array(z.string().min(1)).max(10).default([]),
  }),
  z.object({
    type: z.literal("issues"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("alternatives"),
    title: z.string().min(1).max(120).optional(),
    body: z.string().max(2000).optional(),
    claims: z.array(SynthesizedClaimSchema).max(20).default([]),
  }),
  z.object({
    type: z.literal("fit"),
    items: z.array(ProductFitSchema).max(10).default([]),
  }),
  z.object({
    type: z.literal("needs_check"),
    items: z.array(z.string().min(1).max(240)).max(10).default([]),
  }),
  z.object({
    type: z.literal("followups"),
    suggestions: z.array(z.string().min(1).max(200)).max(6).default([]),
  }),
])
export type ReportBlockDto = z.infer<typeof ReportBlockSchema>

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
  isOutOfScope: z.boolean().optional(),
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
  title: z.string().trim().min(1).max(200).optional(),
  isShared: z.boolean(),
  shareToken: z.string().min(1).optional(),
  intent: ResearchSessionIntentSchema,
  status: ResearchStatusSchema,
  clarifications: z.array(ClarificationQuestionSchema).max(3).optional(),
  stages: z.array(ResearchStageStateSchema).max(15),
  productIds: z.array(ObjectIdStringSchema).max(20),
  feedback: z.array(ResearchFeedbackSchema).max(50).optional(),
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
  monetization: SourceMonetizationSchema.optional(),
  observedAt: IsoDateTimeSchema,
})
export type ReportSourceCitationDto = z.infer<typeof ReportSourceCitationSchema>

export const ResearchReportSchema = z.object({
  id: ObjectIdStringSchema,
  sessionId: ObjectIdStringSchema,
  userId: z.string().min(1),
  schemaVersion: z.number().int().min(1),
  verdict: ReportVerdictSchema,
  blocks: z.array(ReportBlockSchema).max(30).default([]),
  notices: z.array(ReportNoticeSchema).max(10).default([]),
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

export const CreateResearchResponseSchema = z.object({
  id: ObjectIdStringSchema,
  status: ResearchStatusSchema.optional(),
  clarifications: z.array(ClarificationQuestionSchema).max(3).optional(),
  report: ResearchReportSchema.optional(),
})
export type CreateResearchResponseDto = z.infer<
  typeof CreateResearchResponseSchema
>

export const ActionProposalStatusSchema = z.enum([
  "NEEDS_INPUT",
  "READY_TO_CONFIRM",
  "EXECUTING",
  "EXECUTED",
  "CANCELLED",
])
export type ActionProposalStatus = z.infer<typeof ActionProposalStatusSchema>

export const ProposedActionTypeSchema = z.enum([
  "CREATE_PRICE_ALERT",
  "SAVE_PRODUCT",
  "SET_USER_PREFERENCE",
  "INGEST_PRODUCT_URL",
  "REFRESH_PRODUCT",
  "COMPARE_VARIANTS",
])
export type ProposedActionType = z.infer<typeof ProposedActionTypeSchema>

export const ActionNotificationPatchSchema = z.object({
  email: z.boolean().optional(),
  webPush: z.boolean().optional(),
  inApp: z.boolean().optional(),
})
export type ActionNotificationPatchDto = z.infer<
  typeof ActionNotificationPatchSchema
>

export const ActionPreferencePatchSchema = z.object({
  country: CountryCodeSchema.optional(),
  currency: CurrencyCodeSchema.optional(),
  budgetSensitivity: ImportanceLevelSchema.optional(),
  longevityPreference: ImportanceLevelSchema.optional(),
  repairabilityImportance: ImportanceLevelSchema.optional(),
  warrantyImportance: ImportanceLevelSchema.optional(),
  localSellerPreference: ImportanceLevelSchema.optional(),
  premiumPreference: PremiumPreferenceSchema.optional(),
  notifications: ActionNotificationPatchSchema.optional(),
})
export type ActionPreferencePatchDto = z.infer<
  typeof ActionPreferencePatchSchema
>

export const ProposedActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("CREATE_PRICE_ALERT"),
    productId: ObjectIdStringSchema.optional(),
    variantId: ObjectIdStringSchema.optional(),
    productName: z.string().trim().min(1).max(200),
    productSlug: z.string().trim().min(1).max(160).optional(),
    alertType: AlertTypeSchema.default("TARGET_PRICE"),
    targetPriceMinor: z.number().int().positive().optional(),
    percentDrop: z.number().positive().max(95).optional(),
    currency: CurrencyCodeSchema.default("BDT"),
    country: CountryCodeSchema.default("BD"),
    sellerIds: z.array(ObjectIdStringSchema).max(20).default([]),
    sellerNames: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
    channels: z
      .array(NotificationChannelSchema)
      .min(1)
      .max(3)
      .default(["IN_APP", "EMAIL"]),
  }),
  z.object({
    type: z.literal("SAVE_PRODUCT"),
    productId: ObjectIdStringSchema.optional(),
    variantId: ObjectIdStringSchema.optional(),
    productName: z.string().trim().min(1).max(200),
    productSlug: z.string().trim().min(1).max(160).optional(),
    country: CountryCodeSchema.default("BD"),
    notes: z.string().trim().max(500).optional(),
  }),
  z.object({
    type: z.literal("SET_USER_PREFERENCE"),
    preferencePatch: ActionPreferencePatchSchema,
  }),
  z.object({
    type: z.literal("INGEST_PRODUCT_URL"),
    url: z.string().url().max(1000),
    country: CountryCodeSchema.default("BD"),
    currency: CurrencyCodeSchema.default("BDT"),
  }),
  z.object({
    type: z.literal("REFRESH_PRODUCT"),
    productId: ObjectIdStringSchema,
    productName: z.string().trim().min(1).max(200),
    productSlug: z.string().trim().min(1).max(160).optional(),
  }),
  z.object({
    type: z.literal("COMPARE_VARIANTS"),
    variantIds: z.array(ObjectIdStringSchema).min(2).max(3),
    productNames: z.array(z.string().trim().min(1).max(200)).min(2).max(3),
  }),
])
export type ProposedActionDto = z.infer<typeof ProposedActionSchema>

export const ActionProposalSchema = z.object({
  actionId: z.string().trim().min(1).max(80),
  status: ActionProposalStatusSchema,
  action: ProposedActionSchema,
  missingFields: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  clarifications: z.array(ClarificationQuestionSchema).max(3).default([]),
  preferencePatch: ActionPreferencePatchSchema.optional(),
  requiresAccount: z.boolean(),
  summary: z.string().trim().min(1).max(500),
  resultUrl: z.string().trim().min(1).max(500).optional(),
  executedAt: IsoDateTimeSchema.optional(),
})
export type ActionProposalDto = z.infer<typeof ActionProposalSchema>

export const ResearchMessageSchema = z.object({
  id: ObjectIdStringSchema,
  sessionId: ObjectIdStringSchema,
  userId: z.string().min(1),
  role: MessageRoleSchema,
  content: z.string().min(1).max(4000),
  evidenceIds: z.array(ObjectIdStringSchema).max(20),
  modelInfo: ModelInfoSchema.optional(),
  actionProposal: ActionProposalSchema.optional(),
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
  actionProposal: ActionProposalSchema.optional(),
})
export type PostResearchMessageResponseDto = z.infer<
  typeof PostResearchMessageResponseSchema
>

export const ConfirmResearchActionSchema = z.object({
  messageId: ObjectIdStringSchema,
  actionId: z.string().trim().min(1).max(80),
  preferencePatch: ActionPreferencePatchSchema.optional(),
  actionOverrides: z
    .object({
      variantId: ObjectIdStringSchema.optional(),
      targetPriceMinor: z.number().int().positive().optional(),
      percentDrop: z.number().positive().max(95).optional(),
      channels: z.array(NotificationChannelSchema).min(1).max(3).optional(),
      alertType: AlertTypeSchema.optional(),
      sellerIds: z.array(ObjectIdStringSchema).max(20).optional(),
    })
    .optional(),
})
export type ConfirmResearchActionDto = z.infer<
  typeof ConfirmResearchActionSchema
>

export const CancelResearchActionSchema = z.object({
  messageId: ObjectIdStringSchema,
  actionId: z.string().trim().min(1).max(80),
})
export type CancelResearchActionDto = z.infer<
  typeof CancelResearchActionSchema
>

export const ConfirmResearchActionResponseSchema = z.object({
  message: ResearchMessageSchema,
  resultUrl: z.string().trim().min(1).max(500).optional(),
})
export type ConfirmResearchActionResponseDto = z.infer<
  typeof ConfirmResearchActionResponseSchema
>

export const ShareResearchResponseSchema = z.object({
  shareToken: z.string().min(1),
})
export type ShareResearchResponseDto = z.infer<
  typeof ShareResearchResponseSchema
>

export const ResearchStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("status"),
    stage: z.string().min(1),
  }),
  z.object({
    type: z.literal("delta"),
    text: z.string(),
  }),
  z.object({
    type: z.literal("done"),
    data: PostResearchMessageResponseSchema,
  }),
  z.object({
    type: z.literal("error"),
    message: z.string().min(1),
  }),
])
export type ResearchStreamEventDto = z.infer<typeof ResearchStreamEventSchema>
