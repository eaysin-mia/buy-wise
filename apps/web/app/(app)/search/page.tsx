import type { Metadata } from "next"
import Link from "next/link"
import { BrandListResponseSchema } from "@buywise/dtos/catalog"
import { Button } from "@workspace/ui/components/button"
import { SparklesIcon } from "lucide-react"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { API_ROUTES } from "@/constants/api-routes"
import { APP_ROUTES } from "@/constants/app-routes"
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
    <>
      <AppHeader
        title={MESSAGES.search.title}
        actions={
          <Button
            size="sm"
            render={<Link href={APP_ROUTES.RESEARCH} />}
            nativeButton={false}
          >
            <SparklesIcon data-icon="inline-start" aria-hidden="true" />
            <span>Start AI Research</span>
          </Button>
        }
      />
      <AppContent className="flex flex-1 flex-col gap-6">
        <SearchCatalogClient
          initialQuery={params.q ?? ""}
          initialCategory={params.category}
          initialBrand={params.brand}
          results={results}
          allCategories={categoriesRes.items}
          allBrands={brandsRes.items}
        />
      </AppContent>
    </>
  )
}
