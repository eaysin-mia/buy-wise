import { z } from "zod"

import { ResolvedSpecSchema } from "../catalog/catalog.dto.js"
import { EvidenceSubjectSchema } from "../enums.js"
import {
  ClaimKindSchema,
  ClaimSupportSchema,
} from "../evidence/evidence.enums.js"
import { PublicListingItemSchema } from "../listings/listings.dto.js"
import { VariantPriceSummarySchema } from "../prices/prices.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  ObjectIdStringSchema,
} from "../primitives.js"
import {
  ReportSectionKeySchema,
  ReportVerdictSchema,
  ResearchModeSchema,
} from "../research/research.enums.js"
import { AlternativeExplanationSchema } from "./alternative-engine.dto.js"
import { ReviewAnalysisSchema } from "./review-analyzer.dto.js"

export const SynthesizedClaimSchema = z.object({
  text: z.string().min(1),
  support: ClaimSupportSchema.default("UNVERIFIED"),
  claimKind: ClaimKindSchema.default("AI_DERIVED"),
  evidenceIds: z.array(z.string().min(1)).max(20).default([]),
})

export type SynthesizedClaimDto = z.infer<typeof SynthesizedClaimSchema>

export const FitItemBadgeSchema = z.object({
  label: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).max(20).default([]),
})

export type FitItemBadgeDto = z.infer<typeof FitItemBadgeSchema>

export const ProductFitSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  productName: z.string().min(1).max(160).optional(),
  rank: z.number().int().min(1),
  passed: z.array(FitItemBadgeSchema).max(20).default([]),
  tradeoffs: z.array(FitItemBadgeSchema).max(20).default([]),
})

export type ProductFitDto = z.infer<typeof ProductFitSchema>

export const ReportSectionDraftSchema = z.object({
  key: ReportSectionKeySchema,
  title: z.string().min(1),
  body: z.string().min(1),
  claims: z.array(SynthesizedClaimSchema).max(30).default([]),
})

export type ReportSectionDraftDto = z.infer<typeof ReportSectionDraftSchema>

export const ResearchSynthesizerProductContextSchema = z.object({
  id: ObjectIdStringSchema,
  name: z.string().min(1),
  slug: z.string().min(1),
  defaultVariantId: ObjectIdStringSchema,
  specs: z.array(ResolvedSpecSchema).max(100),
})

export type ResearchSynthesizerProductContextDto = z.infer<
  typeof ResearchSynthesizerProductContextSchema
>

export const ResearchSynthesizerEvidenceContextSchema = z.object({
  id: ObjectIdStringSchema,
  productId: ObjectIdStringSchema.optional(),
  subject: EvidenceSubjectSchema,
  subjectKey: z.string().max(120).optional(),
  claimKind: ClaimKindSchema,
  claim: z.string().min(1).max(500),
  confidence: z.number().min(0).max(1),
})

export type ResearchSynthesizerEvidenceContextDto = z.infer<
  typeof ResearchSynthesizerEvidenceContextSchema
>

export const ResearchSynthesizerInputSchema = z.object({
  mode: ResearchModeSchema,
  rawInput: z.string().min(1).max(2000),
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  products: z.array(ResearchSynthesizerProductContextSchema).max(20),
  priceSummaries: z.array(VariantPriceSummarySchema).max(20),
  listings: z.array(PublicListingItemSchema).max(20),
  evidence: z.array(ResearchSynthesizerEvidenceContextSchema).max(50),
  reviewAnalysis: ReviewAnalysisSchema.optional(),
  alternatives: z.array(AlternativeExplanationSchema).max(20).optional(),
})

export type ResearchSynthesizerInputDto = z.infer<
  typeof ResearchSynthesizerInputSchema
>

export const ResearchSynthesizerOutputSchema = z.object({
  verdict: ReportVerdictSchema,
  condition: SynthesizedClaimSchema.optional(),
  sections: z.array(ReportSectionDraftSchema).max(20),
  fit: z.array(ProductFitSchema).max(10).default([]),
  needsCheck: z.array(z.string().min(1).max(240)).max(10).optional(),
  followups: z.array(z.string().min(1).max(200)).max(6).optional(),
})

export type ResearchSynthesizerOutputDto = z.infer<
  typeof ResearchSynthesizerOutputSchema
>

export const FollowUpOutputSchema = z.object({
  answer: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).max(20).default([]),
  claims: z.array(SynthesizedClaimSchema).max(20).default([]),
})

export type FollowUpOutputDto = z.infer<typeof FollowUpOutputSchema>
