import { z } from "zod"

import {
  ConditionSchema,
  FlagSeveritySchema,
  ListingFlagSchema,
  MatchMethodSchema,
  MatchResultSchema,
  MatchStateSchema,
} from "../enums.js"
import { ObjectIdStringSchema } from "../primitives.js"
import { ParsedIdentifierSchema } from "../sources/sources.dto.js"

export const MatchCandidateInputSchema = z.object({
  sourceId: ObjectIdStringSchema,
  title: z.string().trim().min(1).max(400),
  brandName: z.string().trim().min(1).max(120).optional(),
  modelNumber: z.string().trim().min(1).max(80).optional(),
  condition: ConditionSchema.default("NEW"),
  identifiers: z.array(ParsedIdentifierSchema).max(10).default([]),
  attributes: z.record(z.string().max(60), z.string().max(200)).default({}),
})
export type MatchCandidateInputDto = z.infer<typeof MatchCandidateInputSchema>

export const ListingFlagDecisionSchema = z.object({
  code: ListingFlagSchema,
  severity: FlagSeveritySchema,
  detail: z.string().max(300),
})
export type ListingFlagDecisionDto = z.infer<typeof ListingFlagDecisionSchema>

export const MatchRejectReasonSchema = z.enum(["ACCESSORY_OR_PART"])
export type MatchRejectReason = z.infer<typeof MatchRejectReasonSchema>

export const EntityMatchDecisionSchema = z.object({
  rejected: z.boolean(),
  rejectReason: MatchRejectReasonSchema.optional(),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  result: MatchResultSchema,
  state: MatchStateSchema,
  method: MatchMethodSchema,
  confidence: z.number().min(0).max(1),
  reasons: z.array(z.string().max(200)).max(20),
  candidateVariantIds: z.array(ObjectIdStringSchema).max(10).default([]),
  flags: z.array(ListingFlagDecisionSchema).max(10).default([]),
})
export type EntityMatchDecisionDto = z.infer<typeof EntityMatchDecisionSchema>
