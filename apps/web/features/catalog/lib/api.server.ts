import {
  type CategoryListResponseDto,
  CategoryListResponseSchema,
  type CompareResponseDto,
  CompareResponseSchema,
  type ListCategoriesQueryDto,
  type ProductReadResponseDto,
  ProductReadResponseSchema,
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
import {
  buildComparePath,
  buildSearchProductsPath,
} from "@/features/catalog/lib/api"
import { apiServer } from "@/lib/api-server"

export function searchProductsServer(
  query?: Partial<SearchProductsQueryDto>
): Promise<SearchProductsResponseDto> {
  return apiServer(buildSearchProductsPath(query), {
    schema: SearchProductsResponseSchema,
  })
}

export function listCategoriesServer(
  query?: Partial<ListCategoriesQueryDto>
): Promise<CategoryListResponseDto> {
  const params = new URLSearchParams()
  if (query?.parent) params.set("parent", query.parent)
  if (query?.limit !== undefined) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  const qs = params.toString()
  return apiServer(
    qs ? `${API_ROUTES.CATEGORIES}?${qs}` : API_ROUTES.CATEGORIES,
    {
      schema: CategoryListResponseSchema,
    }
  )
}

export function getProductServer(
  idOrSlug: string
): Promise<ProductReadResponseDto> {
  return apiServer(API_ROUTES.PRODUCT_BY_SLUG(idOrSlug), {
    schema: ProductReadResponseSchema,
  })
}

export function listProductVariantsServer(
  productId: string
): Promise<ProductVariantDto[]> {
  return apiServer(API_ROUTES.PRODUCT_VARIANTS(productId), {
    schema: z.array(ProductVariantSchema),
  })
}

export function listSpecDefinitionsServer(
  categoryId: string
): Promise<SpecDefinitionDto[]> {
  return apiServer(
    `${API_ROUTES.SPEC_DEFINITIONS}?categoryId=${encodeURIComponent(categoryId)}`,
    { schema: z.array(SpecDefinitionSchema) }
  )
}

export function compareVariantsServer(query: {
  variantIds: readonly string[]
  country?: string
  currency?: string
}): Promise<CompareResponseDto> {
  return apiServer(buildComparePath(query), {
    schema: CompareResponseSchema,
  })
}
