import { z } from "zod"

export const ProductRelationshipTypeSchema = z.enum([
  "SUCCESSOR",
  "ALTERNATIVE",
  "ACCESSORY",
  "BUNDLE_CONTAINS",
])

export const PricePositionSchema = z.enum(["CHEAPER", "SIMILAR", "PREMIUM"])

export const AlternativeCandidateInputSchema = z.object({
  productId: z.string().min(1),
  name: z.string().min(1),
  relationship: ProductRelationshipTypeSchema,
  pricePosition: PricePositionSchema,
  priceDeltaMinor: z.number().int(),
  currency: z.string().length(3),
  keySpecs: z.record(z.string(), z.string()),
  evidenceIds: z.array(z.string().min(1)),
})

export type AlternativeCandidateInputDto = z.infer<
  typeof AlternativeCandidateInputSchema
>

export const AlternativeExplanationSchema = z.object({
  productId: z.string().min(1),
  relationship: ProductRelationshipTypeSchema,
  pricePosition: PricePositionSchema,
  similarities: z.array(z.string().min(1)),
  differences: z.array(z.string().min(1)),
  advantages: z.array(z.string().min(1)),
  tradeOffs: z.array(z.string().min(1)),
  evidenceIds: z.array(z.string().min(1)),
})

export const AlternativeEngineOutputSchema = z.object({
  alternatives: z.array(AlternativeExplanationSchema),
})

export type AlternativeEngineOutputDto = z.infer<
  typeof AlternativeEngineOutputSchema
>
