import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"

import { AppContent, AppHeader } from "@/components/layout/app-header"
import { APP_ROUTES } from "@/constants/app-routes"
import { ProductDetailClient } from "@/features/catalog/components/product-detail-client"
import {
  getProductServer,
  listProductVariantsServer,
  listSpecDefinitionsServer,
} from "@/features/catalog/lib/api.server"
import {
  getProductEvidenceServer,
  getProductSpecsServer,
} from "@/features/evidence/lib/api.server"
import { getProductListingsServer } from "@/features/listings/lib/api.server"
import {
  getPriceHistoryServer,
  getPriceSummaryServer,
} from "@/features/prices/lib/api.server"
import { ApiError } from "@/lib/api-errors"
import { env } from "@/lib/env"
import { fromMinorUnits } from "@/utils/format-money"

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  try {
    const res = await getProductServer(slug)
    if ("redirectTo" in res) {
      return {}
    }
    return {
      title: res.name,
      description:
        res.description ??
        `Verified prices, specs, and evidence for ${res.name}.`,
      alternates: {
        canonical: `${env.NEXT_PUBLIC_SITE_URL}${APP_ROUTES.PRODUCT(res.slug)}`,
      },
    }
  } catch {
    return {}
  }
}

export default async function ProductPage({
  params,
}: {
  readonly params: Promise<{ slug: string }>
}) {
  const { slug } = await params

  let productRes: Awaited<ReturnType<typeof getProductServer>>
  try {
    productRes = await getProductServer(slug)
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 404) {
      notFound()
    }
    throw err
  }

  if ("redirectTo" in productRes) {
    permanentRedirect(productRes.redirectTo)
  }

  const [
    variants,
    specDefinitions,
    specsRes,
    listingsRes,
    priceSummary,
    priceHistory,
    evidenceRes,
  ] = await Promise.all([
    listProductVariantsServer(productRes.id).catch(() => []),
    listSpecDefinitionsServer(productRes.categoryId).catch(() => []),
    getProductSpecsServer(productRes.id, {
      variantId: productRes.defaultVariantId,
    }).catch(() => ({ productId: productRes.id, specs: productRes.specs })),
    getProductListingsServer(productRes.id, {
      variantId: productRes.defaultVariantId,
      sort: "price",
    }).catch(() => ({ productId: productRes.id, items: [] })),
    getPriceSummaryServer(productRes.id, {
      variantId: productRes.defaultVariantId,
    }).catch(() => null),
    getPriceHistoryServer(productRes.id, {
      variantId: productRes.defaultVariantId,
      range: "90d",
    }).catch(() => null),
    getProductEvidenceServer(productRes.id, { limit: 20 }).catch(() => ({
      items: [],
      nextCursor: null,
    })),
  ])

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: productRes.name,
    description: productRes.description,
    image: productRes.images.map((img) => img.url),
    offers: listingsRes.items
      .filter((l) => l.current.priceMinor !== undefined)
      .slice(0, 10)
      .map((l) => ({
        "@type": "Offer",
        url: `${env.NEXT_PUBLIC_SITE_URL}${l.outPath}`,
        priceCurrency: l.currency,
        price: fromMinorUnits(l.current.priceMinor!, l.currency),
        availability:
          l.current.availability === "IN_STOCK"
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
      })),
  }

  return (
    <>
      <AppHeader title={productRes.name} backHref={APP_ROUTES.SEARCH} />
      <AppContent>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ProductDetailClient
          product={productRes}
          variants={variants}
          specDefinitions={specDefinitions}
          initialSpecs={specsRes.specs}
          initialListings={listingsRes.items}
          initialPriceSummary={priceSummary}
          initialPriceHistory={priceHistory}
          initialEvidence={evidenceRes.items}
        />
      </AppContent>
    </>
  )
}
