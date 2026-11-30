import { z } from "zod"

import { ClaimKindSchema } from "./evidence.enums.js"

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
