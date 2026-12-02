import { ErrorCode, ErrorCodeSchema } from "@buywise/dtos"
import { z } from "zod"

export class ApiError extends Error {
  readonly statusCode: number
  readonly code: ErrorCode
  readonly retryAfterSeconds?: number
  readonly details?: unknown

  constructor(
    message: string,
    options: {
      statusCode?: number
      code?: ErrorCode
      retryAfterSeconds?: number
      details?: unknown
    } = {}
  ) {
    super(message)
    this.name = new.target.name
    this.statusCode = options.statusCode ?? 500
    this.code = options.code ?? ErrorCode.INTERNAL_ERROR
    this.retryAfterSeconds = options.retryAfterSeconds
    this.details = options.details
  }
}

export class UnauthorizedError extends ApiError {
  constructor(
    message = "Authentication required",
    code: ErrorCode = ErrorCode.UNAUTHORIZED
  ) {
    super(message, { statusCode: 401, code })
  }
}

export class ForbiddenError extends ApiError {
  constructor(
    message = "You do not have permission to perform this action",
    code: ErrorCode = ErrorCode.FORBIDDEN
  ) {
    super(message, { statusCode: 403, code })
  }
}

const ApiErrorPayloadSchema = z.object({
  error: z
    .object({
      code: ErrorCodeSchema.optional(),
      message: z.string().optional(),
      statusCode: z.number().optional(),
    })
    .optional(),
})

function parseRetryAfterSeconds(header: string | null): number | undefined {
  if (!header) return undefined
  const trimmed = header.trim()
  if (/^\d+$/.test(trimmed)) {
    const secs = Number(trimmed)
    return Number.isFinite(secs) && secs > 0 ? secs : undefined
  }
  const targetMs = Date.parse(trimmed)
  if (!Number.isNaN(targetMs)) {
    const diffSec = Math.ceil((targetMs - Date.now()) / 1000)
    return diffSec > 0 ? diffSec : undefined
  }
  return undefined
}

export async function parseApiErrorResponse(
  response: Response,
  fallbackPrefix = "Request failed"
): Promise<ApiError> {
  const raw: unknown = await response.json().catch(() => null)
  const parsed = ApiErrorPayloadSchema.safeParse(raw)
  const err = parsed.success ? parsed.data.error : undefined
  const retryAfterSeconds = parseRetryAfterSeconds(
    response.headers.get("retry-after")
  )

  return new ApiError(
    err?.message ?? `${fallbackPrefix} (${response.status})`,
    {
      statusCode: err?.statusCode ?? response.status,
      code: err?.code ?? ErrorCode.INTERNAL_ERROR,
      retryAfterSeconds,
    }
  )
}
