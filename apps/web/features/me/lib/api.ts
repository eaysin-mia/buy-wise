import { z } from "zod"
import {
  type ListSavedProductsQueryDto,
  SavedProductListResponseSchema,
  type SavedProductDto,
  SavedProductSchema,
  type SaveProductDto,
  type UpdateSavedProductDto,
  type UpsertUserPreferenceDto,
  type UserPreferenceDto,
  UserPreferenceSchema,
  type WatchlistResponseDto,
  WatchlistResponseSchema,
} from "@buywise/dtos/me"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

const EmptyVoidSchema = z.undefined()

export function getPreferences(): Promise<UserPreferenceDto> {
  return apiClient(API_ROUTES.ME_PREFERENCES, {
    schema: UserPreferenceSchema,
  })
}

export function upsertPreferences(
  input: UpsertUserPreferenceDto
): Promise<UserPreferenceDto> {
  return apiClient(API_ROUTES.ME_PREFERENCES, {
    method: "PUT",
    body: input,
    schema: UserPreferenceSchema,
  })
}

export function listSavedProducts(query?: Partial<ListSavedProductsQueryDto>) {
  const params = new URLSearchParams()
  if (query?.limit) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  if (query?.trackingOnly !== undefined) {
    params.set("trackingOnly", String(query.trackingOnly))
  }
  const qs = params.toString()
  return apiClient(qs ? `${API_ROUTES.ME_SAVED}?${qs}` : API_ROUTES.ME_SAVED, {
    schema: SavedProductListResponseSchema,
  })
}

export function saveProduct(payload: {
  readonly input: SaveProductDto
  readonly idempotencyKey: string
}): Promise<SavedProductDto> {
  return apiClient(API_ROUTES.ME_SAVED, {
    method: "POST",
    body: payload.input,
    idempotencyKey: payload.idempotencyKey,
    schema: SavedProductSchema,
  })
}

export function updateSavedProduct(
  id: string,
  input: UpdateSavedProductDto
): Promise<SavedProductDto> {
  return apiClient(API_ROUTES.ME_SAVED_BY_ID(id), {
    method: "PATCH",
    body: input,
    schema: SavedProductSchema,
  })
}

export function deleteSavedProduct(id: string): Promise<undefined> {
  return apiClient(API_ROUTES.ME_SAVED_BY_ID(id), {
    method: "DELETE",
    schema: EmptyVoidSchema,
  })
}

export function getWatchlist(): Promise<WatchlistResponseDto> {
  return apiClient(API_ROUTES.ME_WATCHLIST, {
    schema: WatchlistResponseSchema,
  })
}
