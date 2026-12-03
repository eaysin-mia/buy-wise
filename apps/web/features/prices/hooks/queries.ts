import type {
  PriceHistoryQueryDto,
  PriceSummaryQueryDto,
} from "@buywise/dtos/prices"
import { queryOptions, useQuery } from "@tanstack/react-query"

import { getPriceHistory, getPriceSummary } from "@/features/prices/lib/api"

export const pricesKeys = {
  all: ["prices"] as const,
  summary: (productId: string, query?: Partial<PriceSummaryQueryDto>) =>
    [...pricesKeys.all, "summary", productId, query ?? {}] as const,
  history: (productId: string, query?: Partial<PriceHistoryQueryDto>) =>
    [...pricesKeys.all, "history", productId, query ?? {}] as const,
}

export const priceSummaryQueryOptions = (
  productId: string,
  query?: Partial<PriceSummaryQueryDto>
) =>
  queryOptions({
    queryKey: pricesKeys.summary(productId, query),
    queryFn: () => getPriceSummary(productId, query),
    enabled: Boolean(productId),
  })

export const priceHistoryQueryOptions = (
  productId: string,
  query?: Partial<PriceHistoryQueryDto>
) =>
  queryOptions({
    queryKey: pricesKeys.history(productId, query),
    queryFn: () => getPriceHistory(productId, query),
    enabled: Boolean(productId),
  })

export function usePriceSummary(
  productId: string,
  query?: Partial<PriceSummaryQueryDto>
) {
  return useQuery(priceSummaryQueryOptions(productId, query))
}

export function usePriceHistory(
  productId: string,
  query?: Partial<PriceHistoryQueryDto>
) {
  return useQuery(priceHistoryQueryOptions(productId, query))
}
