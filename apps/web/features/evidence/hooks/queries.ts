import type {
  EvidenceQueryDto,
  ProductSpecsQueryDto,
} from "@buywise/dtos/evidence"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  getProductEvidence,
  getProductSpecs,
} from "@/features/evidence/lib/api"

export const evidenceKeys = {
  all: ["evidence"] as const,
  specs: (productId: string, query?: Partial<ProductSpecsQueryDto>) =>
    [...evidenceKeys.all, "specs", productId, query ?? {}] as const,
  list: (productId: string, query?: Partial<EvidenceQueryDto>) =>
    [...evidenceKeys.all, "list", productId, query ?? {}] as const,
}

export const productSpecsQueryOptions = (
  productId: string,
  query?: Partial<ProductSpecsQueryDto>
) =>
  queryOptions({
    queryKey: evidenceKeys.specs(productId, query),
    queryFn: () => getProductSpecs(productId, query),
    enabled: Boolean(productId),
  })

export const productEvidenceQueryOptions = (
  productId: string,
  query?: Partial<EvidenceQueryDto>
) =>
  queryOptions({
    queryKey: evidenceKeys.list(productId, query),
    queryFn: () => getProductEvidence(productId, query),
    enabled: Boolean(productId),
  })

export function useProductSpecs(
  productId: string,
  query?: Partial<ProductSpecsQueryDto>
) {
  return useQuery(productSpecsQueryOptions(productId, query))
}

export function useProductEvidence(
  productId: string,
  query?: Partial<EvidenceQueryDto>
) {
  return useQuery(productEvidenceQueryOptions(productId, query))
}
