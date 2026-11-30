import {
  type FollowUpOutputDto,
  FollowUpOutputSchema,
  type ResearchSynthesizerOutputDto,
  ResearchSynthesizerOutputSchema,
} from "@buywise/dtos/ai"
import {
  type CreateResearchDto,
  type CreateResearchMessageDto,
  type CreateResearchResponseDto,
  CreateResearchResponseSchema,
} from "@buywise/dtos/research"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

export function startResearch(
  input: CreateResearchDto,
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
  input: CreateResearchMessageDto
): Promise<FollowUpOutputDto> {
  return apiClient(API_ROUTES.RESEARCH_MESSAGES(sessionId), {
    method: "POST",
    body: input,
    schema: FollowUpOutputSchema,
  })
}
