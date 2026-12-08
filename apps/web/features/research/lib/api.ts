import type { CursorPaginationQueryDto } from "@buywise/dtos"
import {
  type CancelResearchActionDto,
  type ConfirmResearchActionDto,
  type ConfirmResearchActionResponseDto,
  ConfirmResearchActionResponseSchema,
  type CreateResearchDto,
  type CreateResearchMessageDto,
  type CreateResearchResponseDto,
  CreateResearchResponseSchema,
  type PaginatedResearchMessagesDto,
  PaginatedResearchMessagesSchema,
  type PaginatedResearchSessionsDto,
  PaginatedResearchSessionsSchema,
  type PostResearchMessageResponseDto,
  type ResearchMessageDto,
  ResearchMessageSchema,
  type ResearchReportDto,
  ResearchReportSchema,
  type ResearchSessionDto,
  ResearchSessionSchema,
  ResearchStreamEventSchema,
  type ShareResearchResponseDto,
  ShareResearchResponseSchema,
  type SubmitClarificationDto,
  type SubmitResearchFeedbackDto,
  type UpdateResearchDto,
} from "@buywise/dtos/research"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"
import { parseApiErrorResponse } from "@/lib/api-errors"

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

export function renameResearchSession(
  sessionId: string,
  input: UpdateResearchDto
): Promise<ResearchSessionDto> {
  return apiClient(API_ROUTES.RESEARCH_BY_ID(sessionId), {
    method: "PATCH",
    body: input,
    schema: ResearchSessionSchema,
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

export async function streamResearchFollowUp(
  sessionId: string,
  input: CreateResearchMessageDto,
  options: {
    onDelta: (text: string) => void
    onStatus?: (stage: string) => void
    signal?: AbortSignal
  }
): Promise<PostResearchMessageResponseDto> {
  const response = await fetch(API_ROUTES.RESEARCH_MESSAGES_STREAM(sessionId), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(input),
    credentials: "include",
    signal: options.signal,
  })

  if (!response.ok) {
    throw await parseApiErrorResponse(response, "Failed to stream follow-up")
  }

  if (!response.body) {
    throw new Error("Streaming response body is unavailable")
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let donePayload: PostResearchMessageResponseDto | null = null

  const processFrame = (frame: string): void => {
    const lines = frame.split(/\r?\n/)
    for (const line of lines) {
      if (!line.startsWith("data:")) {
        continue
      }
      const rawJson = line.slice(5).trim()
      if (!rawJson) {
        continue
      }
      let parsedJson: unknown
      try {
        parsedJson = JSON.parse(rawJson)
      } catch {
        continue
      }
      const event = ResearchStreamEventSchema.safeParse(parsedJson)
      if (!event.success) {
        continue
      }
      if (event.data.type === "status") {
        options.onStatus?.(event.data.stage)
      } else if (event.data.type === "delta") {
        options.onDelta(event.data.text)
      } else if (event.data.type === "error") {
        throw new Error(event.data.message)
      } else if (event.data.type === "done") {
        donePayload = event.data.data
      }
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) {
        break
      }
      buffer += decoder.decode(value, { stream: true })
      const frames = buffer.split(/\r?\n\r?\n/)
      buffer = frames.pop() ?? ""
      for (const frame of frames) {
        processFrame(frame)
      }
    }

    buffer += decoder.decode()
    if (buffer.trim()) {
      processFrame(buffer)
    }
  } finally {
    reader.releaseLock()
  }

  if (!donePayload) {
    throw new Error("Follow-up stream ended before completion")
  }

  return donePayload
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

export function confirmResearchAction(
  sessionId: string,
  input: ConfirmResearchActionDto,
  idempotencyKey: string
): Promise<ConfirmResearchActionResponseDto> {
  return apiClient(API_ROUTES.RESEARCH_ACTION_CONFIRM(sessionId), {
    method: "POST",
    body: input,
    schema: ConfirmResearchActionResponseSchema,
    idempotencyKey,
  })
}

export function cancelResearchAction(
  sessionId: string,
  input: CancelResearchActionDto
): Promise<ResearchMessageDto> {
  return apiClient(API_ROUTES.RESEARCH_ACTION_CANCEL(sessionId), {
    method: "POST",
    body: input,
    schema: ResearchMessageSchema,
  })
}
