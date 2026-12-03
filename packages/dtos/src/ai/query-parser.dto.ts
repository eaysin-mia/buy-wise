import { z } from "zod"

import { ImportanceLevelSchema } from "../enums.js"
import { CountryCodeSchema, CurrencyCodeSchema } from "../primitives.js"
import { RequirementTypeSchema } from "../research/research.enums.js"

export const QueryParserInputSchema = z.object({
  rawInput: z.string().min(1).max(2000),
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
})

export type QueryParserInputDto = z.infer<typeof QueryParserInputSchema>

export const ParsedRequirementSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  type: RequirementTypeSchema,
  value: z.union([z.string(), z.number(), z.boolean()]).optional(),
  unit: z.string().min(1).optional(),
})

export type ParsedRequirementDto = z.infer<typeof ParsedRequirementSchema>

export const ParsedPrioritySchema = z.object({
  attribute: z.string().min(1),
  level: ImportanceLevelSchema,
})

export type ParsedPriorityDto = z.infer<typeof ParsedPrioritySchema>

export const SuggestedClarificationSchema = z.object({
  key: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).max(6).default([]),
})

export type SuggestedClarificationDto = z.infer<
  typeof SuggestedClarificationSchema
>

export const QueryIntentSchema = z.object({
  categoryText: z.string().min(1).nullable(),
  brandNames: z.array(z.string().min(1)).max(20).default([]),
  productNames: z.array(z.string().min(1)).max(20).default([]),
  budget: z
    .object({
      minMinor: z.number().int().nonnegative().optional(),
      maxMinor: z.number().int().nonnegative().optional(),
      currency: CurrencyCodeSchema,
    })
    .optional(),
  country: CountryCodeSchema,
  usage: z.array(z.string().min(1)).max(20).default([]),
  requirements: z.array(ParsedRequirementSchema).max(20).default([]),
  priorities: z.array(ParsedPrioritySchema).max(20).default([]),
  parseConfidence: z.number().min(0).max(1),
  isOutOfScope: z.boolean().optional(),
  isMetaHelp: z.boolean().optional(),
  clarifications: z.array(SuggestedClarificationSchema).max(3).optional(),
})

export type QueryIntentDto = z.infer<typeof QueryIntentSchema>
