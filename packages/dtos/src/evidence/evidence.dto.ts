import { z } from "zod"

export const ClaimKindSchema = z.enum([
  "SOURCE_CLAIM",
  "INDEPENDENT_MEASUREMENT",
  "USER_OPINION",
  "COMMUNITY_OPINION",
  "SYSTEM_OBSERVATION",
  "AI_DERIVED",
])

export type ClaimKind = z.infer<typeof ClaimKindSchema>

export const EvidenceSupportSchema = z.enum(["VERIFIED", "UNVERIFIED"])
export type EvidenceSupport = z.infer<typeof EvidenceSupportSchema>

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
