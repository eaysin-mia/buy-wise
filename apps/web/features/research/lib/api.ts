import {
  type FollowUpOutputDto,
  FollowUpOutputSchema,
  type ResearchSynthesizerOutputDto,
  ResearchSynthesizerOutputSchema,
} from "@buywise/dtos/ai"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

const CreateResearchResponseSchema = z.object({
  id: z.string().min(1),
})

export type CreateResearchResponseDto = z.infer<
  typeof CreateResearchResponseSchema
>

export interface CreateResearchInput {
  rawInput: string
  inputType: "QUERY" | "URL" | "PRODUCT"
  mode: "PRODUCT" | "COMPARE" | "REQUIREMENTS" | "ALTERNATIVES" | "DEEP"
  country: string
  currency: string
}

export function startResearch(
  input: CreateResearchInput,
  idempotencyKey: string
): Promise<CreateResearchResponseDto> {
  return apiClient(API_ROUTES.RESEARCH, {
    method: "POST",
    body: input,
    schema: CreateResearchResponseSchema,
    idempotencyKey,
  })
}

export function getResearchReport(
  sessionId: string
): Promise<ResearchSynthesizerOutputDto> {
  return apiClient(API_ROUTES.RESEARCH_REPORT(sessionId), {
    schema: ResearchSynthesizerOutputSchema,
  })
}

export function askResearchFollowUp(
  sessionId: string,
  question: string
): Promise<FollowUpOutputDto> {
  return apiClient(API_ROUTES.RESEARCH_MESSAGES(sessionId), {
    method: "POST",
    body: { question },
    schema: FollowUpOutputSchema,
  })
}
