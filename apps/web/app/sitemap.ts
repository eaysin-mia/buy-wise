import type { MetadataRoute } from "next"

import { API_ROUTES } from "@/constants/api-routes"
import { APP_ROUTES } from "@/constants/app-routes"
import { getApiBaseUrl, env } from "@/lib/env"
import {
  CategoryListResponseSchema,
  SearchProductsResponseSchema,
} from "@buywise/dtos/catalog"

export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const apiBaseUrl = getApiBaseUrl()
  const staticRoutes = [
    "",
    APP_ROUTES.SEARCH,
    APP_ROUTES.COMPARE,
    APP_ROUTES.TERMS,
    APP_ROUTES.PRIVACY,
  ]

  const entries: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: `${env.NEXT_PUBLIC_SITE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: route === "" ? 1 : 0.6,
  }))

  try {
    const [productsRes, categoriesRes] = await Promise.all([
      fetch(new URL(`${API_ROUTES.SEARCH}?limit=50`, apiBaseUrl), {
        cache: "no-store",
      }),
      fetch(new URL(`${API_ROUTES.CATEGORIES}?limit=50`, apiBaseUrl), {
        cache: "no-store",
      }),
    ])

    if (productsRes.ok) {
      const parsed = SearchProductsResponseSchema.safeParse(
        await productsRes.json()
      )
      if (parsed.success) {
        for (const product of parsed.data.items) {
          entries.push({
            url: `${env.NEXT_PUBLIC_SITE_URL}${APP_ROUTES.PRODUCT(product.slug)}`,
            lastModified: new Date(product.updatedAt),
            changeFrequency: "daily",
            priority: 0.8,
          })
        }
      }
    }

    if (categoriesRes.ok) {
      const parsed = CategoryListResponseSchema.safeParse(
        await categoriesRes.json()
      )
      if (parsed.success) {
        for (const cat of parsed.data.items) {
          entries.push({
            url: `${env.NEXT_PUBLIC_SITE_URL}${APP_ROUTES.SEARCH}?category=${encodeURIComponent(cat.slug)}`,
            lastModified: new Date(cat.updatedAt),
            changeFrequency: "weekly",
            priority: 0.7,
          })
        }
      }
    }
  } catch {
    // Keep static routes available while the API is temporarily unavailable.
  }

  return entries
}
