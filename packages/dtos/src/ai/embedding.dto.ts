import { z } from "zod"

import { EmbeddingOwnerTypeSchema } from "./ai.enums.js"

export const EmbeddingSchema = z.object({
  id: z.string().min(1),
  ownerType: EmbeddingOwnerTypeSchema,
  ownerId: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.number().int().positive(),
  textHash: z.string().min(1),
  vector: z.array(z.number()),
  createdAt: z.string().datetime(),
})

export const EmbeddingDtoSchema = EmbeddingSchema
export type EmbeddingDto = z.infer<typeof EmbeddingSchema>
