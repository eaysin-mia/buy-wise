import type { ProductListingsQueryDto } from "@buywise/dtos/listings"
import { queryOptions, useQuery } from "@tanstack/react-query"

import { getProductListings } from "@/features/listings/lib/api"

export const listingsKeys = {
  all: ["listings"] as const,
  product: (productId: string, query?: Partial<ProductListingsQueryDto>) =>
    [...listingsKeys.all, "product", productId, query ?? {}] as const,
}

export const productListingsQueryOptions = (
  productId: string,
  query?: Partial<ProductListingsQueryDto>
) =>
  queryOptions({
    queryKey: listingsKeys.product(productId, query),
    queryFn: () => getProductListings(productId, query),
    enabled: Boolean(productId),
  })

export function useProductListings(
  productId: string,
  query?: Partial<ProductListingsQueryDto>
) {
  return useQuery(productListingsQueryOptions(productId, query))
}
