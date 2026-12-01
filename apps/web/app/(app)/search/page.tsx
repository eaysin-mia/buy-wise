import type { Metadata } from "next"
import { API_ROUTES } from "@/constants/api-routes"
import { BrandListResponseSchema } from "@buywise/dtos/catalog"

import { MESSAGES } from "@/constants/messages"
import { SearchCatalogClient } from "@/features/catalog/components/search-catalog-client"
import {
  listCategoriesServer,
  searchProductsServer,
} from "@/features/catalog/lib/api.server"
import { apiServer } from "@/lib/api-server"

export const metadata: Metadata = {
  title: MESSAGES.search.title,
}

export default async function SearchPage({
  searchParams,
}: {
  readonly searchParams: Promise<{
    q?: string
    category?: string
    brand?: string
    cursor?: string
  }>
}) {
  const params = await searchParams

  const [results, categoriesRes, brandsRes] = await Promise.all([
    searchProductsServer({
      q: params.q,
      category: params.category,
      brand: params.brand,
      cursor: params.cursor,
    }).catch(() => ({
      items: [],
      nextCursor: null,
      brands: [],
      categories: [],
    })),
    listCategoriesServer({ limit: 50 }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
    apiServer(`${API_ROUTES.BRANDS}?limit=50`, {
      schema: BrandListResponseSchema,
    }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
  ])

  return (
    <main className="container flex flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">
        {MESSAGES.search.title}
      </h1>
      <SearchCatalogClient
        initialQuery={params.q ?? ""}
        initialCategory={params.category}
        initialBrand={params.brand}
        results={results}
        allCategories={categoriesRes.items}
        allBrands={brandsRes.items}
      />
    </main>
  )
}
