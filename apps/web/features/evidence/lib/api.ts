import { ObjectIdStringSchema } from "@buywise/dtos"
import { ResolvedSpecSchema } from "@buywise/dtos/catalog"
import {
  type EvidenceQueryDto,
  type PaginatedEvidenceDto,
  PaginatedEvidenceSchema,
  type ProductSpecsQueryDto,
} from "@buywise/dtos/evidence"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

export const ProductSpecsResponseSchema = z.object({
  productId: ObjectIdStringSchema,
  specs: z.array(ResolvedSpecSchema),
})
export type ProductSpecsResponseDto = z.infer<typeof ProductSpecsResponseSchema>

export function buildProductSpecsPath(
  productId: string,
  query?: Partial<ProductSpecsQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.variantId) params.set("variantId", query.variantId)
  const qs = params.toString()
  const base = API_ROUTES.PRODUCT_SPECS(productId)
  return qs ? `${base}?${qs}` : base
}

export function buildProductEvidencePath(
  productId: string,
  query?: Partial<EvidenceQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.subject) params.set("subject", query.subject)
  if (query?.subjectKey) params.set("subjectKey", query.subjectKey)
  if (query?.claimKind) params.set("claimKind", query.claimKind)
  if (query?.variantId) params.set("variantId", query.variantId)
  if (query?.limit !== undefined) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  const qs = params.toString()
  const base = API_ROUTES.PRODUCT_EVIDENCE(productId)
  return qs ? `${base}?${qs}` : base
}

export function getProductSpecs(
  productId: string,
  query?: Partial<ProductSpecsQueryDto>
): Promise<ProductSpecsResponseDto> {
  return apiClient(buildProductSpecsPath(productId, query), {
    schema: ProductSpecsResponseSchema,
  })
}

export function getProductEvidence(
  productId: string,
  query?: Partial<EvidenceQueryDto>
): Promise<PaginatedEvidenceDto> {
  return apiClient(buildProductEvidencePath(productId, query), {
    schema: PaginatedEvidenceSchema,
  })
}
