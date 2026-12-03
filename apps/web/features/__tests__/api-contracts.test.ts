import { describe, expect, it, vi } from "vitest"

import {
  buildComparePath,
  buildSearchProductsPath,
  searchProducts,
} from "@/features/catalog/lib/api"
import { buildProductSpecsPath } from "@/features/evidence/lib/api"
import { buildProductListingsPath } from "@/features/listings/lib/api"
import { buildPriceHistoryPath } from "@/features/prices/lib/api"
import { ApiError, parseApiErrorResponse } from "@/lib/api-errors"
import { formatMoney } from "@/utils/format-money"

describe("web feature API contracts & utils", () => {
  it("formats minor-unit currencies deterministically", () => {
    expect(formatMoney({ amountMinor: 150000, currency: "BDT" })).toContain(
      "1,500"
    )
    expect(formatMoney({ amountMinor: 19999, currency: "USD" }, "en-US")).toBe(
      "$199.99"
    )
    expect(formatMoney({ amountMinor: 1200, currency: "JPY" }, "en-US")).toBe(
      "¥1,200"
    )
  })

  it("builds deterministic feature API paths", () => {
    expect(buildSearchProductsPath({ q: "sony", category: "audio" })).toBe(
      "/v1/search?q=sony&category=audio"
    )
    expect(
      buildComparePath({
        variantIds: ["65f1a2b3c4d5e6f7a8b9c001", "65f1a2b3c4d5e6f7a8b9c002"],
        country: "BD",
      })
    ).toBe(
      "/v1/compare?variantIds=65f1a2b3c4d5e6f7a8b9c001%2C65f1a2b3c4d5e6f7a8b9c002&country=BD"
    )
    expect(
      buildProductListingsPath("65f1a2b3c4d5e6f7a8b9c001", { sort: "total" })
    ).toBe("/v1/products/65f1a2b3c4d5e6f7a8b9c001/listings?sort=total")
    expect(
      buildPriceHistoryPath("65f1a2b3c4d5e6f7a8b9c001", { range: "90d" })
    ).toBe("/v1/products/65f1a2b3c4d5e6f7a8b9c001/price-history?range=90d")
    expect(
      buildProductSpecsPath("65f1a2b3c4d5e6f7a8b9c001", {
        variantId: "65f1a2b3c4d5e6f7a8b9c002",
      })
    ).toBe(
      "/v1/products/65f1a2b3c4d5e6f7a8b9c001/specs?variantId=65f1a2b3c4d5e6f7a8b9c002"
    )
  })

  it("validates API responses with Zod and maps non-OK errors cleanly", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          items: [],
          nextCursor: null,
          brands: [],
          categories: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )
    vi.stubGlobal("fetch", fetchMock)

    const res = await searchProducts({ q: "pixel" })
    expect(res.items).toEqual([])
    expect(res.nextCursor).toBeNull()

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests",
            statusCode: 429,
            path: "/v1/search",
            timestamp: "2026-12-01T00:00:00.000Z",
          },
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      )
    )

    await expect(searchProducts({ q: "pixel" })).rejects.toThrow(ApiError)
    vi.unstubAllGlobals()
  })

  it("extracts Retry-After seconds into ApiError.retryAfterSeconds", async () => {
    const response = new Response(
      JSON.stringify({
        error: {
          code: "AI_PROVIDER_ERROR",
          message:
            "AI research service is temporarily at capacity. Please try again shortly.",
          statusCode: 429,
        },
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": "42",
        },
      }
    )

    const err = await parseApiErrorResponse(response)
    expect(err.statusCode).toBe(429)
    expect(err.code).toBe("AI_PROVIDER_ERROR")
    expect(err.retryAfterSeconds).toBe(42)
  })
})
