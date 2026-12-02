import type { ListSavedProductsQueryDto } from "@buywise/dtos/me"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  getPreferences,
  getWatchlist,
  listSavedProducts,
} from "@/features/me/lib/api"

export const meKeys = {
  all: ["me"] as const,
  preferences: () => [...meKeys.all, "preferences"] as const,
  saved: (query?: Partial<ListSavedProductsQueryDto>) =>
    [...meKeys.all, "saved", query ?? {}] as const,
  watchlist: () => [...meKeys.all, "watchlist"] as const,
}

export const preferencesQueryOptions = () =>
  queryOptions({
    queryKey: meKeys.preferences(),
    queryFn: () => getPreferences(),
  })

export const savedProductsQueryOptions = (
  query?: Partial<ListSavedProductsQueryDto>
) =>
  queryOptions({
    queryKey: meKeys.saved(query),
    queryFn: () => listSavedProducts(query),
  })

export const watchlistQueryOptions = () =>
  queryOptions({
    queryKey: meKeys.watchlist(),
    queryFn: () => getWatchlist(),
  })

export function usePreferences() {
  return useQuery(preferencesQueryOptions())
}

export function useSavedProducts(query?: Partial<ListSavedProductsQueryDto>) {
  return useQuery(savedProductsQueryOptions(query))
}

export function useWatchlist() {
  return useQuery(watchlistQueryOptions())
}
