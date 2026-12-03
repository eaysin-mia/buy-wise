import { z } from "zod"

import { CurrencyCodeSchema } from "../primitives.js"
import {
  PricePositionSchema,
  ProductRelationshipTypeSchema,
} from "./ai.enums.js"

export const AlternativeCandidateInputSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  relationship: ProductRelationshipTypeSchema,
  pricePosition: PricePositionSchema,
  priceDeltaMinor: z.number().int(),
  currency: CurrencyCodeSchema,
  keySpecs: z.record(z.string(), z.string()),
  evidenceIds: z.array(z.string().min(1)).max(20),
})

export type AlternativeCandidateInputDto = z.infer<
  typeof AlternativeCandidateInputSchema
>

export const AlternativeExplanationSchema = z.object({
  productId: z.string().min(1),
  relationship: ProductRelationshipTypeSchema,
  pricePosition: PricePositionSchema,
  similarities: z.array(z.string().min(1)).max(20),
  differences: z.array(z.string().min(1)).max(20),
  advantages: z.array(z.string().min(1)).max(20),
  tradeOffs: z.array(z.string().min(1)).max(20),
  evidenceIds: z.array(z.string().min(1)).max(20),
})

export type AlternativeExplanationDto = z.infer<
  typeof AlternativeExplanationSchema
>

export const AlternativeEngineOutputSchema = z.object({
  alternatives: z.array(AlternativeExplanationSchema).max(20),
})

export type AlternativeEngineOutputDto = z.infer<
  typeof AlternativeEngineOutputSchema
>
