import { z } from "zod"

export const SentimentSchema = z.enum([
  "POSITIVE",
  "NEGATIVE",
  "MIXED",
  "NEUTRAL",
])
export type Sentiment = z.infer<typeof SentimentSchema>

export const ProductRelationshipTypeSchema = z.enum([
  "SUCCESSOR",
  "ALTERNATIVE",
  "ACCESSORY",
  "BUNDLE_CONTAINS",
])
export type ProductRelationshipType = z.infer<
  typeof ProductRelationshipTypeSchema
>

export const PricePositionSchema = z.enum(["CHEAPER", "SIMILAR", "PREMIUM"])
export type PricePosition = z.infer<typeof PricePositionSchema>

export const EmbeddingOwnerTypeSchema = z.enum(["PRODUCT"])
export type EmbeddingOwnerType = z.infer<typeof EmbeddingOwnerTypeSchema>
