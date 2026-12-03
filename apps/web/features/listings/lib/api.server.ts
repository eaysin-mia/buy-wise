import type { ProductListingsQueryDto } from "@buywise/dtos/listings"

import {
  buildProductListingsPath,
  type ProductListingsResponseDto,
  ProductListingsResponseSchema,
} from "@/features/listings/lib/api"
import { apiServer } from "@/lib/api-server"

export function getProductListingsServer(
  productId: string,
  query?: Partial<ProductListingsQueryDto>
): Promise<ProductListingsResponseDto> {
  return apiServer(buildProductListingsPath(productId, query), {
    schema: ProductListingsResponseSchema,
  })
}
