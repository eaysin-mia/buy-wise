import { z } from "zod"
import type { ZodType } from "zod"

import { ApiError } from "@/lib/api-errors"

export type ApiClientOptions<T> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  schema: ZodType<T>
  idempotencyKey?: string
  signal?: AbortSignal
}

const ApiErrorPayloadSchema = z.object({
  error: z
    .object({
      code: z.string().optional(),
      message: z.string().optional(),
      statusCode: z.number().optional(),
    })
    .optional(),
})

export async function apiClient<T>(
  path: string,
  options: ApiClientOptions<T>
): Promise<T> {
  const headers = new Headers()
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json")
  }
  if (options.idempotencyKey) {
    headers.set("Idempotency-Key", options.idempotencyKey)
  }

  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    credentials: "include",
    signal: options.signal,
  })

  if (!response.ok) {
    const raw: unknown = await response.json().catch(() => null)
    const parsed = ApiErrorPayloadSchema.safeParse(raw)
    const err = parsed.success ? parsed.data.error : undefined
    throw new ApiError(err?.message ?? `Request failed (${response.status})`, {
      statusCode: err?.statusCode ?? response.status,
      code: err?.code ?? "INTERNAL_ERROR",
    })
  }

  if (response.status === 204) {
    return options.schema.parse(undefined)
  }

  const json: unknown = await response.json()
  return options.schema.parse(json)
}
