import type {
  ListBrandsQueryDto,
  ListCategoriesQueryDto,
  SearchProductsQueryDto,
} from "@buywise/dtos/catalog"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  compareVariants,
  getProduct,
  listBrands,
  listCategories,
  listProductVariants,
  listSpecDefinitions,
  searchProducts,
} from "@/features/catalog/lib/api"

export const catalogKeys = {
  all: ["catalog"] as const,
  search: (query?: Partial<SearchProductsQueryDto>) =>
    [...catalogKeys.all, "search", query ?? {}] as const,
  categories: (query?: Partial<ListCategoriesQueryDto>) =>
    [...catalogKeys.all, "categories", query ?? {}] as const,
  brands: (query?: Partial<ListBrandsQueryDto>) =>
    [...catalogKeys.all, "brands", query ?? {}] as const,
  product: (idOrSlug: string) =>
    [...catalogKeys.all, "product", idOrSlug] as const,
  variants: (productId: string) =>
    [...catalogKeys.all, "variants", productId] as const,
  specDefs: (categoryId: string) =>
    [...catalogKeys.all, "specDefs", categoryId] as const,
  compare: (variantIds: readonly string[], country?: string) =>
    [...catalogKeys.all, "compare", variantIds, country ?? "BD"] as const,
}

export const searchProductsQueryOptions = (
  query?: Partial<SearchProductsQueryDto>,
  enabled = true
) =>
  queryOptions({
    queryKey: catalogKeys.search(query),
    queryFn: () => searchProducts(query),
    enabled,
  })

export const categoriesQueryOptions = (
  query?: Partial<ListCategoriesQueryDto>
) =>
  queryOptions({
    queryKey: catalogKeys.categories(query),
    queryFn: () => listCategories(query),
  })

export const brandsQueryOptions = (query?: Partial<ListBrandsQueryDto>) =>
  queryOptions({
    queryKey: catalogKeys.brands(query),
    queryFn: () => listBrands(query),
  })

export const productQueryOptions = (idOrSlug: string) =>
  queryOptions({
    queryKey: catalogKeys.product(idOrSlug),
    queryFn: () => getProduct(idOrSlug),
    enabled: Boolean(idOrSlug),
  })

export const productVariantsQueryOptions = (productId: string) =>
  queryOptions({
    queryKey: catalogKeys.variants(productId),
    queryFn: () => listProductVariants(productId),
    enabled: Boolean(productId),
  })

export const specDefinitionsQueryOptions = (categoryId: string) =>
  queryOptions({
    queryKey: catalogKeys.specDefs(categoryId),
    queryFn: () => listSpecDefinitions(categoryId),
    enabled: Boolean(categoryId),
  })

export const compareVariantsQueryOptions = (query: {
  variantIds: readonly string[]
  country?: string
  currency?: string
}) =>
  queryOptions({
    queryKey: catalogKeys.compare(query.variantIds, query.country),
    queryFn: () => compareVariants(query),
    enabled: query.variantIds.length > 0,
  })

export function useSearchProducts(
  query?: Partial<SearchProductsQueryDto>,
  enabled = true
) {
  return useQuery(searchProductsQueryOptions(query, enabled))
}

export function useCategories(query?: Partial<ListCategoriesQueryDto>) {
  return useQuery(categoriesQueryOptions(query))
}

export function useBrands(query?: Partial<ListBrandsQueryDto>) {
  return useQuery(brandsQueryOptions(query))
}

export function useProduct(idOrSlug: string) {
  return useQuery(productQueryOptions(idOrSlug))
}

export function useProductVariants(productId: string) {
  return useQuery(productVariantsQueryOptions(productId))
}

export function useCompareVariants(query: {
  variantIds: readonly string[]
  country?: string
  currency?: string
}) {
  return useQuery(compareVariantsQueryOptions(query))
}
