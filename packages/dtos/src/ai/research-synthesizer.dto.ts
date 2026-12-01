import { z } from "zod"

import {
  ClaimKindSchema,
  ClaimSupportSchema,
} from "../evidence/evidence.enums.js"
import {
  ReportSectionKeySchema,
  ReportVerdictSchema,
} from "../research/research.enums.js"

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

export const ResearchSynthesizerOutputSchema = z.object({
  verdict: ReportVerdictSchema,
  sections: z.array(ReportSectionDraftSchema).max(20),
  fit: z.array(ProductFitSchema).max(10).default([]),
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
