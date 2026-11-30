import { z } from "zod"

import { ImportanceLevelSchema } from "../enums.js"
import { SentimentSchema } from "./ai.enums.js"

export const ReviewExcerptInputSchema = z.object({
  id: z.string().min(1),
  evidenceId: z.string().min(1),
  rating: z.number().min(0).max(5).nullable(),
  verifiedPurchase: z.boolean().default(false),
  excerpt: z.string().min(1).max(500),
})

export type ReviewExcerptInputDto = z.infer<typeof ReviewExcerptInputSchema>

export const ReviewThemeSummarySchema = z.object({
  theme: z.string().min(1),
  sentiment: SentimentSchema,
  summary: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).max(20),
})

export const IssueClusterDraftSchema = z.object({
  title: z.string().min(1),
  severity: ImportanceLevelSchema,
  isolatedReport: z.boolean(),
  evidenceIds: z.array(z.string().min(1)).max(20),
})

export const ReviewAnalysisSchema = z.object({
  overallSentiment: SentimentSchema,
  themes: z.array(ReviewThemeSummarySchema),
  pros: z.array(
    z.object({
      point: z.string().min(1),
      evidenceIds: z.array(z.string().min(1)).max(20),
    })
  ),
  cons: z.array(
    z.object({
      point: z.string().min(1),
      evidenceIds: z.array(z.string().min(1)).max(20),
    })
  ),
  issueClusters: z.array(IssueClusterDraftSchema),
})

export type ReviewAnalysisDto = z.infer<typeof ReviewAnalysisSchema>
