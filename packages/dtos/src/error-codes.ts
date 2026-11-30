import { z } from "zod"

export const ErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMIT_EXCEEDED",
  "AI_QUOTA_EXCEEDED",
  "AI_PROVIDER_ERROR",
  "AI_OUTPUT_INVALID",
  "INTERNAL_ERROR",
])

export const ErrorCode = ErrorCodeSchema.enum
export type ErrorCode = z.infer<typeof ErrorCodeSchema>
