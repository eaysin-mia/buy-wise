import { z } from "zod"

export const QueryParserInputSchema = z.object({
  rawInput: z.string().min(1).max(2000),
  country: z.string().length(2).default("BD"),
  currency: z.string().length(3).default("BDT"),
})

export type QueryParserInputDto = z.infer<typeof QueryParserInputSchema>

export const QueryIntentSchema = z.object({
  category: z.string().min(1).nullable(),
  brand: z.string().min(1).nullable(),
  model: z.string().min(1).nullable(),
  budgetMinor: z.number().int().nonnegative().nullable(),
  currency: z.string().length(3),
  country: z.string().length(2),
  intendedUse: z.array(z.string().min(1)).default([]),
  requiredFeatures: z.array(z.string().min(1)).default([]),
  preferredFeatures: z.array(z.string().min(1)).default([]),
  excludedFeatures: z.array(z.string().min(1)).default([]),
  priorities: z.array(z.string().min(1)).default([]),
})

export type QueryIntentDto = z.infer<typeof QueryIntentSchema>
