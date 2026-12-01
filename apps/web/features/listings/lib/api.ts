import { ObjectIdStringSchema } from "@buywise/dtos"
import {
  type ProductListingsQueryDto,
  type PublicListingItemDto,
  PublicListingItemSchema,
} from "@buywise/dtos/listings"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

export const ProductListingsResponseSchema = z.object({
  productId: ObjectIdStringSchema,
  items: z.array(PublicListingItemSchema),
})
export type ProductListingsResponseDto = z.infer<
  typeof ProductListingsResponseSchema
>

export function buildProductListingsPath(
  productId: string,
  query?: Partial<ProductListingsQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.variantId) params.set("variantId", query.variantId)
  if (query?.condition) params.set("condition", query.condition)
  if (query?.sellerType) params.set("sellerType", query.sellerType)
  if (query?.country) params.set("country", query.country)
  if (query?.sort) params.set("sort", query.sort)
  const qs = params.toString()
  const base = API_ROUTES.PRODUCT_LISTINGS(productId)
  return qs ? `${base}?${qs}` : base
}

export function getProductListings(
  productId: string,
  query?: Partial<ProductListingsQueryDto>
): Promise<{ productId: string; items: PublicListingItemDto[] }> {
  return apiClient(buildProductListingsPath(productId, query), {
    schema: ProductListingsResponseSchema,
  })
}
