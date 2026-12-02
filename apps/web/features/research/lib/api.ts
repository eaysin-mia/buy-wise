import type { CursorPaginationQueryDto } from "@buywise/dtos"
import {
  type CreateResearchDto,
  type CreateResearchMessageDto,
  type CreateResearchResponseDto,
  CreateResearchResponseSchema,
  type PaginatedResearchMessagesDto,
  PaginatedResearchMessagesSchema,
  type PaginatedResearchSessionsDto,
  PaginatedResearchSessionsSchema,
  type PostResearchMessageResponseDto,
  PostResearchMessageResponseSchema,
  type ResearchReportDto,
  ResearchReportSchema,
  type ResearchSessionDto,
  ResearchSessionSchema,
  type ShareResearchResponseDto,
  ShareResearchResponseSchema,
  type SubmitClarificationDto,
  type SubmitResearchFeedbackDto,
} from "@buywise/dtos/research"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

function buildPaginationPath(
  basePath: string,
  query?: Partial<CursorPaginationQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.limit !== undefined) {
    params.set("limit", String(query.limit))
  }
  if (query?.cursor) {
    params.set("cursor", query.cursor)
  }
  const qs = params.toString()
  return qs ? `${basePath}?${qs}` : basePath
}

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

export function clarifyResearch(
  sessionId: string,
  input: SubmitClarificationDto
): Promise<CreateResearchResponseDto> {
  return apiClient(API_ROUTES.RESEARCH_CLARIFY(sessionId), {
    method: "POST",
    body: input,
    schema: CreateResearchResponseSchema,
  })
}

export function listResearchHistory(
  query?: Partial<CursorPaginationQueryDto>
): Promise<PaginatedResearchSessionsDto> {
  return apiClient(buildPaginationPath(API_ROUTES.RESEARCH, query), {
    schema: PaginatedResearchSessionsSchema,
  })
}

export function getResearchSession(
  sessionId: string
): Promise<ResearchSessionDto> {
  return apiClient(API_ROUTES.RESEARCH_BY_ID(sessionId), {
    schema: ResearchSessionSchema,
  })
}

export function cancelResearchSession(
  sessionId: string
): Promise<ResearchSessionDto> {
  return apiClient(API_ROUTES.RESEARCH_CANCEL(sessionId), {
    method: "POST",
    schema: ResearchSessionSchema,
  })
}

export function regenerateResearch(
  sessionId: string
): Promise<CreateResearchResponseDto> {
  return apiClient(API_ROUTES.RESEARCH_REGENERATE(sessionId), {
    method: "POST",
    schema: CreateResearchResponseSchema,
  })
}

export function deleteResearchSession(sessionId: string): Promise<void> {
  return apiClient(API_ROUTES.RESEARCH_BY_ID(sessionId), {
    method: "DELETE",
    schema: z.void(),
  })
}

export function getResearchReport(
  sessionId: string
): Promise<ResearchReportDto> {
  return apiClient(API_ROUTES.RESEARCH_REPORT(sessionId), {
    schema: ResearchReportSchema,
  })
}

export function getSharedResearchReport(
  token: string
): Promise<ResearchReportDto> {
  return apiClient(API_ROUTES.RESEARCH_SHARED_REPORT(token), {
    schema: ResearchReportSchema,
  })
}

export function shareResearchSession(
  sessionId: string
): Promise<ShareResearchResponseDto> {
  return apiClient(API_ROUTES.RESEARCH_SHARE(sessionId), {
    method: "POST",
    schema: ShareResearchResponseSchema,
  })
}

export function unshareResearchSession(sessionId: string): Promise<void> {
  return apiClient(API_ROUTES.RESEARCH_SHARE(sessionId), {
    method: "DELETE",
    schema: z.void(),
  })
}

export function listResearchMessages(
  sessionId: string,
  query?: Partial<CursorPaginationQueryDto>
): Promise<PaginatedResearchMessagesDto> {
  return apiClient(
    buildPaginationPath(API_ROUTES.RESEARCH_MESSAGES(sessionId), query),
    {
      schema: PaginatedResearchMessagesSchema,
    }
  )
}

export function askResearchFollowUp(
  sessionId: string,
  input: CreateResearchMessageDto
): Promise<PostResearchMessageResponseDto> {
  return apiClient(API_ROUTES.RESEARCH_MESSAGES(sessionId), {
    method: "POST",
    body: input,
    schema: PostResearchMessageResponseSchema,
  })
}

export function submitResearchFeedback(
  sessionId: string,
  input: SubmitResearchFeedbackDto
): Promise<ResearchSessionDto> {
  return apiClient(API_ROUTES.RESEARCH_FEEDBACK(sessionId), {
    method: "POST",
    body: input,
    schema: ResearchSessionSchema,
  })
}
