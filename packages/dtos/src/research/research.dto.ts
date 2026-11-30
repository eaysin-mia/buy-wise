import { z } from "zod"

export const VerdictSchema = z.enum([
  "BUY_NOW",
  "WAIT",
  "CONSIDER_ALTERNATIVES",
  "INSUFFICIENT_DATA",
])

export type Verdict = z.infer<typeof VerdictSchema>

export const ResearchModeSchema = z.enum([
  "PRODUCT",
  "COMPARE",
  "REQUIREMENTS",
  "ALTERNATIVES",
  "DEEP",
])

export type ResearchMode = z.infer<typeof ResearchModeSchema>
