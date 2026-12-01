import {
  type PriceHistoryQueryDto,
  type PriceHistoryResponseDto,
  PriceHistoryResponseSchema,
  type PriceSummaryQueryDto,
  type VariantPriceSummaryDto,
  VariantPriceSummarySchema,
} from "@buywise/dtos/prices"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

export const NullablePriceSummarySchema = VariantPriceSummarySchema.nullable()

export function buildPriceSummaryPath(
  productId: string,
  query?: Partial<PriceSummaryQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.variantId) params.set("variantId", query.variantId)
  if (query?.country) params.set("country", query.country)
  if (query?.currency) params.set("currency", query.currency)
  if (query?.condition) params.set("condition", query.condition)
  const qs = params.toString()
  const base = API_ROUTES.PRODUCT_PRICE_SUMMARY(productId)
  return qs ? `${base}?${qs}` : base
}

export function buildPriceHistoryPath(
  productId: string,
  query?: Partial<PriceHistoryQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.variantId) params.set("variantId", query.variantId)
  if (query?.country) params.set("country", query.country)
  if (query?.currency) params.set("currency", query.currency)
  if (query?.condition) params.set("condition", query.condition)
  if (query?.range) params.set("range", query.range)
  const qs = params.toString()
  const base = API_ROUTES.PRODUCT_PRICE_HISTORY(productId)
  return qs ? `${base}?${qs}` : base
}

export function getPriceSummary(
  productId: string,
  query?: Partial<PriceSummaryQueryDto>
): Promise<VariantPriceSummaryDto | null> {
  return apiClient(buildPriceSummaryPath(productId, query), {
    schema: NullablePriceSummarySchema,
  })
}

export function getPriceHistory(
  productId: string,
  query?: Partial<PriceHistoryQueryDto>
): Promise<PriceHistoryResponseDto> {
  return apiClient(buildPriceHistoryPath(productId, query), {
    schema: PriceHistoryResponseSchema,
  })
}
