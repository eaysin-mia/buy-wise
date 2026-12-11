import "server-only"

import { headers } from "next/headers"
import type { ZodType } from "zod"

import { parseApiErrorResponse } from "@/lib/api-errors"
import { getApiBaseUrl } from "@/lib/env"

export type ApiServerOptions<T> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  schema: ZodType<T>
  tags?: string[]
  revalidate?: number | false
  cache?: RequestCache
}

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

  const response = await fetch(new URL(path, getApiBaseUrl()), {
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
    throw await parseApiErrorResponse(response, "API request failed")
  }

  if (response.status === 204) {
    return options.schema.parse(undefined)
  }

  const json: unknown = await response.json()
  return options.schema.parse(json)
}
