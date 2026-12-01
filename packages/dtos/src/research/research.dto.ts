import { z } from "zod"

import { CountryCodeSchema, CurrencyCodeSchema } from "../primitives.js"
import {
  QueryInputTypeSchema,
  ResearchModeSchema,
  ResearchStatusSchema,
} from "./research.enums.js"

export const CreateResearchSchema = z.object({
  rawInput: z.string().min(1).max(2000),
  inputType: QueryInputTypeSchema,
  mode: ResearchModeSchema,
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
  productIds: z.array(z.string().min(1)).max(20).optional(),
  variantIds: z.array(z.string().min(1)).max(20).optional(),
})
export type CreateResearchDto = z.infer<typeof CreateResearchSchema>

export const CreateResearchMessageSchema = z.object({
  content: z.string().min(1).max(4000),
  productIds: z.array(z.string().min(1)).max(20).optional(),
  variantIds: z.array(z.string().min(1)).max(20).optional(),
})
export type CreateResearchMessageDto = z.infer<
  typeof CreateResearchMessageSchema
>

export const ClarificationQuestionSchema = z.object({
  key: z.string().min(1),
  question: z.string().min(1),
  options: z.array(z.string().min(1)).max(6).default([]),
})
export type ClarificationQuestionDto = z.infer<
  typeof ClarificationQuestionSchema
>

export const CreateResearchResponseSchema = z.object({
  id: z.string().min(1),
  status: ResearchStatusSchema.optional(),
  clarifications: z.array(ClarificationQuestionSchema).max(3).optional(),
})
export type CreateResearchResponseDto = z.infer<
  typeof CreateResearchResponseSchema
>

export const SubmitClarificationSchema = z.object({
  answers: z.record(z.string(), z.string().max(200)).optional(),
  skip: z.boolean().default(false),
})
export type SubmitClarificationDto = z.infer<typeof SubmitClarificationSchema>
