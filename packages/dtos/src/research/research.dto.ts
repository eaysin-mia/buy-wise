import { z } from "zod"

import { QueryInputTypeSchema, ResearchModeSchema } from "./research.enums.js"

export const CreateResearchSchema = z.object({
  rawInput: z.string().min(1).max(2000),
  inputType: QueryInputTypeSchema,
  mode: ResearchModeSchema,
  country: z.string().length(2).default("BD"),
  currency: z.string().length(3).default("BDT"),
})
export type CreateResearchDto = z.infer<typeof CreateResearchSchema>

export const CreateResearchResponseSchema = z.object({
  id: z.string().min(1),
})
export type CreateResearchResponseDto = z.infer<
  typeof CreateResearchResponseSchema
>
