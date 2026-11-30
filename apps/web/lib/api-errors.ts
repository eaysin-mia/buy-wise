import { ErrorCode, ErrorCodeSchema } from "@buywise/dtos"
import { z } from "zod"

export class ApiError extends Error {
  readonly statusCode: number
  readonly code: ErrorCode
  readonly details?: unknown

  constructor(
    message: string,
    options: {
      statusCode?: number
      code?: ErrorCode
      details?: unknown
    } = {}
  ) {
    super(message)
    this.name = new.target.name
    this.statusCode = options.statusCode ?? 500
    this.code = options.code ?? ErrorCode.INTERNAL_ERROR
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

export async function parseApiErrorResponse(
  response: Response,
  fallbackPrefix = "Request failed"
): Promise<ApiError> {
  const raw: unknown = await response.json().catch(() => null)
  const parsed = ApiErrorPayloadSchema.safeParse(raw)
  const err = parsed.success ? parsed.data.error : undefined

  return new ApiError(
    err?.message ?? `${fallbackPrefix} (${response.status})`,
    {
      statusCode: err?.statusCode ?? response.status,
      code: err?.code ?? ErrorCode.INTERNAL_ERROR,
    }
  )
}
