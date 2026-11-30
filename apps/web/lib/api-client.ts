import type { ZodType } from "zod"

import { parseApiErrorResponse } from "@/lib/api-errors"

export type ApiClientOptions<T> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
  body?: unknown
  schema: ZodType<T>
  idempotencyKey?: string
  signal?: AbortSignal
}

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
    throw await parseApiErrorResponse(response, "Request failed")
  }

  if (response.status === 204) {
    return options.schema.parse(undefined)
  }

  const json: unknown = await response.json()
  return options.schema.parse(json)
}
