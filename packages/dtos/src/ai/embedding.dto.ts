import { z } from "zod"

import { EmbeddingOwnerTypeSchema } from "./ai.enums.js"

export const EmbeddingDtoSchema = z.object({
  id: z.string().min(1),
  ownerType: EmbeddingOwnerTypeSchema,
  ownerId: z.string().min(1),
  model: z.string().min(1),
  dimensions: z.number().int().positive(),
  textHash: z.string().min(1),
  vector: z.array(z.number()),
  createdAt: z.string().datetime(),
})

export type EmbeddingDto = z.infer<typeof EmbeddingDtoSchema>
