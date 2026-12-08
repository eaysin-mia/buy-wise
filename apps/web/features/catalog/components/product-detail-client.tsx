"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type {
  ProductDto,
  ProductVariantDto,
  ResolvedSpecDto,
  SpecDefinitionDto,
} from "@buywise/dtos/catalog"
import type { EvidenceDto } from "@buywise/dtos/evidence"
import type { PublicListingItemDto } from "@buywise/dtos/listings"
import type {
  PriceHistoryRange,
  PriceHistoryResponseDto,
  VariantPriceSummaryDto,
} from "@buywise/dtos/prices"
import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  BellPlusIcon,
  BookmarkCheckIcon,
  BookmarkIcon,
  GitCompareIcon,
  RefreshCwIcon,
  SparklesIcon,
} from "lucide-react"

import { ErrorState } from "@/components/state-feedback"
import { AlertForm } from "@/features/alerts/components/alert-form"
import { VariantPicker } from "@/features/catalog/components/variant-picker"
import { fromEvidenceDto } from "@/features/evidence/components/evidence-chip"
import { SourceList } from "@/features/evidence/components/source-list"
import { SpecTable } from "@/features/evidence/components/spec-table"
import { SellerTable } from "@/features/listings/components/seller-table"
import { useSaveProduct } from "@/features/me/hooks/mutations"
import { PriceBlock } from "@/features/prices/components/price-block"
import { PriceHistoryChart } from "@/features/prices/components/price-history-chart"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { useRefreshProduct } from "@/features/catalog/hooks/mutations"
import { useProductSpecs } from "@/features/evidence/hooks/queries"
import { useProductListings } from "@/features/listings/hooks/queries"
import {
  usePriceHistory,
  usePriceSummary,
} from "@/features/prices/hooks/queries"
import { useStartResearch } from "@/features/research/hooks/mutations"
import { createResearchIdempotencyKey } from "@/features/research/utils/research.utils"
import { ApiError } from "@/lib/api-errors"
import { authClient } from "@/lib/auth-client"

export interface ProductDetailClientProps {
  readonly product: ProductDto
  readonly variants: readonly ProductVariantDto[]
  readonly specDefinitions: readonly SpecDefinitionDto[]
  readonly initialSpecs: readonly ResolvedSpecDto[]
  readonly initialListings: readonly PublicListingItemDto[]
  readonly initialPriceSummary: VariantPriceSummaryDto | null
  readonly initialPriceHistory: PriceHistoryResponseDto | null
  readonly initialEvidence: readonly EvidenceDto[]
}

export function ProductDetailClient({
  product,
  variants,
  specDefinitions,
  initialSpecs,
  initialListings,
  initialPriceSummary,
  initialPriceHistory,
  initialEvidence,
}: ProductDetailClientProps) {
  const router = useRouter()
  const [selectedVariantId, setSelectedVariantId] = useState(
    product.defaultVariantId || variants[0]?.id || ""
  )
  const [range, setRange] = useState<PriceHistoryRange>("90d")
  const [alertDialogOpen, setAlertDialogOpen] = useState(false)
  const [isSaved, setIsSaved] = useState(false)

  const listingsQuery = useProductListings(product.id, {
    variantId: selectedVariantId || undefined,
    sort: "price",
  })
  const summaryQuery = usePriceSummary(product.id, {
    variantId: selectedVariantId || undefined,
  })
  const historyQuery = usePriceHistory(product.id, {
    variantId: selectedVariantId || undefined,
    range,
  })
  const specsQuery = useProductSpecs(product.id, {
    variantId: selectedVariantId || undefined,
  })

  const refreshMutation = useRefreshProduct(product.id)
  const researchMutation = useStartResearch()
  const saveMutation = useSaveProduct()

  const handleSaveToWatchlist = async () => {
    if (!selectedVariantId) return
    try {
      await saveMutation.mutateAsync({
        input: {
          variantId: selectedVariantId,
          country: "BD",
          tracking: { enabled: true },
        },
        idempotencyKey: createResearchIdempotencyKey(),
      })
      setIsSaved(true)
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 403) {
        router.push(APP_ROUTES.SIGN_IN)
      }
    }
  }

  const activeListings = listingsQuery.data?.items ?? initialListings
  const rawSummary =
    summaryQuery.data !== undefined ? summaryQuery.data : initialPriceSummary
  const fallbackLowestListing = activeListings
    .filter(
      (l) =>
        l.current.priceMinor !== undefined &&
        l.current.priceMinor > 0 &&
        (l.current.availability === "IN_STOCK" ||
          l.current.availability === "LOW_STOCK")
    )
    .sort(
      (a, b) => (a.current.priceMinor ?? 0) - (b.current.priceMinor ?? 0)
    )[0]

  const activeSummary: VariantPriceSummaryDto | null =
    rawSummary ??
    (fallbackLowestListing &&
    fallbackLowestListing.current.priceMinor !== undefined &&
    selectedVariantId
      ? {
          id: fallbackLowestListing.id,
          variantId: selectedVariantId,
          productId: product.id,
          country: fallbackLowestListing.country,
          currency: fallbackLowestListing.currency,
          condition: fallbackLowestListing.condition,
          currentLowest: {
            priceMinor: fallbackLowestListing.current.priceMinor,
            listingId: fallbackLowestListing.id,
            sellerId: fallbackLowestListing.sellerId,
            observedAt: fallbackLowestListing.lastCheckedAt,
          },
          allTime: {},
          windows: {},
          changePct: {},
          historyDays: 0,
          offerCount: activeListings.length,
          inStockOfferCount: activeListings.filter(
            (l) => l.current.availability === "IN_STOCK"
          ).length,
          status: "INSUFFICIENT_DATA",
          computedAt: fallbackLowestListing.lastCheckedAt,
        }
      : null)
  const activeHistory = historyQuery.data ?? initialPriceHistory
  const activeSpecs = specsQuery.data?.specs ?? initialSpecs
  const sources = initialEvidence.map((ev) => fromEvidenceDto(ev))

  const compareHref = selectedVariantId
    ? `${APP_ROUTES.COMPARE}?variantIds=${encodeURIComponent(selectedVariantId)}`
    : APP_ROUTES.COMPARE

  const handleStartResearch = async () => {
    const session = await authClient.getSession()
    if (!session.data) {
      await authClient.signIn.anonymous()
    }
    researchMutation.mutate(
      {
        input: {
          rawInput: `Is ${product.name} worth buying?`,
          inputType: "NATURAL_LANGUAGE",
          mode: "PRODUCT",
          country: "BD",
          currency: "BDT",
          productIds: [product.id],
          variantIds: selectedVariantId ? [selectedVariantId] : [],
        },
        idempotencyKey: createResearchIdempotencyKey(),
      },
      {
        onSuccess: (res) => {
          router.push(APP_ROUTES.RESEARCH_SESSION(res.id))
        },
      }
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {researchMutation.error ? (
        <ErrorState error={researchMutation.error} />
      ) : null}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{product.lifecycle.stage}</Badge>
            {product.modelNumber ? (
              <Badge variant="outline">{product.modelNumber}</Badge>
            ) : null}
          </div>
          <CardTitle className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {product.name}
          </CardTitle>
          {product.description ? (
            <CardDescription className="max-w-2xl">
              {product.description}
            </CardDescription>
          ) : null}
        </CardHeader>
        {variants.length > 1 ? (
          <CardContent>
            <VariantPicker
              variants={variants}
              selectedVariantId={selectedVariantId}
              onSelect={setSelectedVariantId}
            />
          </CardContent>
        ) : null}
        <CardFooter className="flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={researchMutation.isPending}
            onClick={() => void handleStartResearch()}
          >
            {researchMutation.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <SparklesIcon data-icon="inline-start" aria-hidden="true" />
            )}
            <span>Deep Research</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            render={<Link href={compareHref} />}
            nativeButton={false}
          >
            <GitCompareIcon data-icon="inline-start" aria-hidden="true" />
            <span>{MESSAGES.common.addToCompare}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!selectedVariantId || saveMutation.isPending}
            onClick={() => void handleSaveToWatchlist()}
          >
            {saveMutation.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : isSaved ? (
              <BookmarkCheckIcon data-icon="inline-start" aria-hidden="true" />
            ) : (
              <BookmarkIcon data-icon="inline-start" aria-hidden="true" />
            )}
            <span>{isSaved ? "Saved" : "Save"}</span>
          </Button>
          {selectedVariantId ? (
            <Dialog open={alertDialogOpen} onOpenChange={setAlertDialogOpen}>
              <DialogTrigger
                render={
                  <Button type="button" variant="outline" size="sm">
                    <BellPlusIcon data-icon="inline-start" aria-hidden="true" />
                    <span>Set alert</span>
                  </Button>
                }
              />
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create price alert</DialogTitle>
                  <DialogDescription>{product.name}</DialogDescription>
                </DialogHeader>
                <AlertForm
                  variantId={selectedVariantId}
                  country="BD"
                  currency={activeSummary?.currency ?? "BDT"}
                  onCreated={() => setAlertDialogOpen(false)}
                />
              </DialogContent>
            </Dialog>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={refreshMutation.isPending}
            onClick={() => refreshMutation.mutate()}
          >
            {refreshMutation.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <RefreshCwIcon data-icon="inline-start" aria-hidden="true" />
            )}
            <span>
              {refreshMutation.isPending
                ? MESSAGES.common.refreshing
                : MESSAGES.common.refreshData}
            </span>
          </Button>
        </CardFooter>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <PriceBlock
            summary={activeSummary}
            isLoading={summaryQuery.isLoading}
          />
          <SellerTable listings={activeListings} />
          <PriceHistoryChart
            history={activeHistory}
            summary={activeSummary}
            range={range}
            onRangeChange={setRange}
          />
        </div>

        <div className="flex flex-col gap-6 lg:col-span-5">
          {activeSpecs.length === 0 ? (
            <Alert variant="info">
              <SparklesIcon aria-hidden="true" />
              <AlertDescription>
                Verified specifications have not been extracted yet. Run Deep
                Research above to gather official and review specs.
              </AlertDescription>
            </Alert>
          ) : null}
          <SpecTable specs={activeSpecs} definitions={specDefinitions} />
          <SourceList sources={sources} />
        </div>
      </div>
    </div>
  )
}
