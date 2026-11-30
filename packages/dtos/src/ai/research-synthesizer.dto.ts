import { z } from "zod"

import { EvidenceSupportSchema } from "../evidence/evidence.dto.js"
import { VerdictSchema } from "../research/research.dto.js"

export const SynthesizedClaimSchema = z.object({
  text: z.string().min(1),
  evidenceIds: z.array(z.string().min(1)).default([]),
  support: EvidenceSupportSchema.default("UNVERIFIED"),
})

export type SynthesizedClaimDto = z.infer<typeof SynthesizedClaimSchema>

export const ResearchSynthesizerOutputSchema = z.object({
  verdict: VerdictSchema,
  summary: z.string().min(1),
  fitFor: z.array(SynthesizedClaimSchema),
  avoidIf: z.array(SynthesizedClaimSchema),
  tradeOffs: z.array(SynthesizedClaimSchema),
  sections: z.array(
    z.object({
      title: z.string().min(1),
      claims: z.array(SynthesizedClaimSchema),
    })
  ),
})

export type ResearchSynthesizerOutputDto = z.infer<
  typeof ResearchSynthesizerOutputSchema
>

export const FollowUpOutputSchema = z.object({
  answer: z.string().min(1),
  claims: z.array(SynthesizedClaimSchema),
})

export type FollowUpOutputDto = z.infer<typeof FollowUpOutputSchema>
