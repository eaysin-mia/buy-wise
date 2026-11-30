import "server-only"

import { headers } from "next/headers"
import { z } from "zod"
import type { ZodType } from "zod"

import { ApiError } from "@/lib/api-errors"
import { env } from "@/lib/env"

export type ApiServerOptions<T> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  schema: ZodType<T>
  tags?: string[]
  revalidate?: number | false
  cache?: RequestCache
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

export async function apiServer<T>(
  path: string,
  options: ApiServerOptions<T>
): Promise<T> {
  const incomingHeaders = await headers()
  const requestHeaders = new Headers()

  const cookie = incomingHeaders.get("cookie")
  if (cookie) {
    requestHeaders.set("cookie", cookie)
  }
  const requestId = incomingHeaders.get("x-request-id")
  if (requestId) {
    requestHeaders.set("x-request-id", requestId)
  }
  if (options.body !== undefined) {
    requestHeaders.set("Content-Type", "application/json")
  }

  const response = await fetch(`${env.API_URL}${path}`, {
    method: options.method ?? "GET",
    headers: requestHeaders,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache:
      options.cache ??
      (options.tags || options.revalidate !== undefined
        ? undefined
        : "no-store"),
    next:
      options.tags || options.revalidate !== undefined
        ? { tags: options.tags, revalidate: options.revalidate }
        : undefined,
  })

  if (!response.ok) {
    const raw: unknown = await response.json().catch(() => null)
    const parsed = ApiErrorPayloadSchema.safeParse(raw)
    const err = parsed.success ? parsed.data.error : undefined
    throw new ApiError(
      err?.message ?? `API request failed (${response.status})`,
      {
        statusCode: err?.statusCode ?? response.status,
        code: err?.code ?? "INTERNAL_ERROR",
      }
    )
  }

  if (response.status === 204) {
    return options.schema.parse(undefined)
  }

  const json: unknown = await response.json()
  return options.schema.parse(json)
}
