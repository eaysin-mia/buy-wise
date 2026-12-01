import type {
  EvidenceQueryDto,
  PaginatedEvidenceDto,
  ProductSpecsQueryDto,
} from "@buywise/dtos/evidence"
import { PaginatedEvidenceSchema } from "@buywise/dtos/evidence"

import {
  buildProductEvidencePath,
  buildProductSpecsPath,
  type ProductSpecsResponseDto,
  ProductSpecsResponseSchema,
} from "@/features/evidence/lib/api"
import { apiServer } from "@/lib/api-server"

export function getProductSpecsServer(
  productId: string,
  query?: Partial<ProductSpecsQueryDto>
): Promise<ProductSpecsResponseDto> {
  return apiServer(buildProductSpecsPath(productId, query), {
    schema: ProductSpecsResponseSchema,
  })
}

export function getProductEvidenceServer(
  productId: string,
  query?: Partial<EvidenceQueryDto>
): Promise<PaginatedEvidenceDto> {
  return apiServer(buildProductEvidencePath(productId, query), {
    schema: PaginatedEvidenceSchema,
  })
}
