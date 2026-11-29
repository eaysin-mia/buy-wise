import "server-only"

import { ZodError } from "zod"

import { AppError } from "@/infra/errors/app-error"
import { logger } from "@/infra/logger/logger"
import type { ApiErrorResponse } from "@/types"

function errorJson(body: ApiErrorResponse, status: number): Response {
  return Response.json(body, { status })
}

export function mapErrorToResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return errorJson(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      error.statusCode
    )
  }

  if (error instanceof ZodError) {
    return errorJson(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid request payload",
          details: error.flatten(),
        },
      },
      400
    )
  }

  if (error instanceof SyntaxError) {
    return errorJson(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid JSON payload",
        },
      },
      400
    )
  }

  logger.error("Unhandled API error", {
    error: error instanceof Error ? error.message : String(error),
  })

  return errorJson(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
      },
    },
    500
  )
}
