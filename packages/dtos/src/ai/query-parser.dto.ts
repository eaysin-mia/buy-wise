import { z } from "zod"

import { ImportanceLevelSchema } from "../enums.js"
import { RequirementTypeSchema } from "../research/research.enums.js"

export const QueryParserInputSchema = z.object({
  rawInput: z.string().min(1).max(2000),
  country: z.string().length(2).default("BD"),
  currency: z.string().length(3).default("BDT"),
})

export type QueryParserInputDto = z.infer<typeof QueryParserInputSchema>

export const ParsedRequirementSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: RequirementTypeSchema,
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  unit: z.string().min(1).optional(),
})

export const ParsedPrioritySchema = z.object({
  attribute: z.string().min(1),
  level: ImportanceLevelSchema,
})

export const QueryIntentSchema = z.object({
  categoryText: z.string().min(1).nullable(),
  brandNames: z.array(z.string().min(1)).default([]),
  productNames: z.array(z.string().min(1)).default([]),
  budget: z
    .object({
      minMinor: z.number().int().nonnegative().optional(),
      maxMinor: z.number().int().nonnegative().optional(),
      currency: z.string().length(3),
    })
    .optional(),
  country: z.string().length(2),
  usage: z.array(z.string().min(1)).default([]),
  requirements: z.array(ParsedRequirementSchema).default([]),
  priorities: z.array(ParsedPrioritySchema).default([]),
  parseConfidence: z.number().min(0).max(1),
})

export type QueryIntentDto = z.infer<typeof QueryIntentSchema>
