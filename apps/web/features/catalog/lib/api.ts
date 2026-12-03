import {
  type BrandListResponseDto,
  BrandListResponseSchema,
  type CategoryListResponseDto,
  CategoryListResponseSchema,
  type CompareResponseDto,
  CompareResponseSchema,
  type ListBrandsQueryDto,
  type ListCategoriesQueryDto,
  type ProductReadResponseDto,
  ProductReadResponseSchema,
  type ProductRefreshResponseDto,
  ProductRefreshResponseSchema,
  type ProductVariantDto,
  ProductVariantSchema,
  type SearchProductsQueryDto,
  type SearchProductsResponseDto,
  SearchProductsResponseSchema,
  type SpecDefinitionDto,
  SpecDefinitionSchema,
} from "@buywise/dtos/catalog"
import { z } from "zod"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

export function buildSearchProductsPath(
  query?: Partial<SearchProductsQueryDto>
): string {
  const params = new URLSearchParams()
  if (query?.q) params.set("q", query.q)
  if (query?.category) params.set("category", query.category)
  if (query?.brand) params.set("brand", query.brand)
  if (query?.country) params.set("country", query.country)
  if (query?.currency) params.set("currency", query.currency)
  if (query?.limit !== undefined) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  const qs = params.toString()
  return qs ? `${API_ROUTES.SEARCH}?${qs}` : API_ROUTES.SEARCH
}

export function buildComparePath(query: {
  variantIds: readonly string[]
  country?: string
  currency?: string
}): string {
  const params = new URLSearchParams()
  params.set("variantIds", query.variantIds.join(","))
  if (query.country) params.set("country", query.country)
  if (query.currency) params.set("currency", query.currency)
  return `${API_ROUTES.COMPARE}?${params.toString()}`
}

export function searchProducts(
  query?: Partial<SearchProductsQueryDto>
): Promise<SearchProductsResponseDto> {
  return apiClient(buildSearchProductsPath(query), {
    schema: SearchProductsResponseSchema,
  })
}

export function listCategories(
  query?: Partial<ListCategoriesQueryDto>
): Promise<CategoryListResponseDto> {
  const params = new URLSearchParams()
  if (query?.parent) params.set("parent", query.parent)
  if (query?.limit !== undefined) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  const qs = params.toString()
  return apiClient(
    qs ? `${API_ROUTES.CATEGORIES}?${qs}` : API_ROUTES.CATEGORIES,
    {
      schema: CategoryListResponseSchema,
    }
  )
}

export function listBrands(
  query?: Partial<ListBrandsQueryDto>
): Promise<BrandListResponseDto> {
  const params = new URLSearchParams()
  if (query?.prefix) params.set("prefix", query.prefix)
  if (query?.limit !== undefined) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  const qs = params.toString()
  return apiClient(qs ? `${API_ROUTES.BRANDS}?${qs}` : API_ROUTES.BRANDS, {
    schema: BrandListResponseSchema,
  })
}

export function getProduct(idOrSlug: string): Promise<ProductReadResponseDto> {
  return apiClient(API_ROUTES.PRODUCT_BY_SLUG(idOrSlug), {
    schema: ProductReadResponseSchema,
  })
}

export function listProductVariants(
  productId: string
): Promise<ProductVariantDto[]> {
  return apiClient(API_ROUTES.PRODUCT_VARIANTS(productId), {
    schema: z.array(ProductVariantSchema),
  })
}

export function listSpecDefinitions(
  categoryId: string
): Promise<SpecDefinitionDto[]> {
  return apiClient(
    `${API_ROUTES.SPEC_DEFINITIONS}?categoryId=${encodeURIComponent(categoryId)}`,
    { schema: z.array(SpecDefinitionSchema) }
  )
}

export function compareVariants(query: {
  variantIds: readonly string[]
  country?: string
  currency?: string
}): Promise<CompareResponseDto> {
  return apiClient(buildComparePath(query), {
    schema: CompareResponseSchema,
  })
}

export function refreshProduct(
  productId: string
): Promise<ProductRefreshResponseDto> {
  return apiClient(API_ROUTES.PRODUCT_REFRESH(productId), {
    method: "POST",
    schema: ProductRefreshResponseSchema,
  })
}
