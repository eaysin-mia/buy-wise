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
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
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
  const activeSummary =
    summaryQuery.data !== undefined ? summaryQuery.data : initialPriceSummary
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
          rawInput: product.name,
          inputType: "PRODUCT_NAME",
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
      {/* 1. What is it */}
      <header className="flex flex-col gap-4 border-b pb-6 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{product.lifecycle.stage}</Badge>
            {product.modelNumber ? (
              <Badge variant="outline">{product.modelNumber}</Badge>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {product.name}
          </h1>
          {product.description ? (
            <p className="max-w-2xl text-sm text-muted-foreground">
              {product.description}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </header>

      <VariantPicker
        variants={variants}
        selectedVariantId={selectedVariantId}
        onSelect={setSelectedVariantId}
      />

      {/* 2. Current price & status */}
      <PriceBlock summary={activeSummary} isLoading={summaryQuery.isLoading} />

      {/* 3. Where to buy */}
      <SellerTable listings={activeListings} />

      {/* 4. Specifications */}
      <SpecTable specs={activeSpecs} definitions={specDefinitions} />

      {/* 5. Price history */}
      <PriceHistoryChart
        history={activeHistory}
        summary={activeSummary}
        range={range}
        onRangeChange={setRange}
      />

      {/* 6. Detailed evidence */}
      <SourceList sources={sources} />
    </div>
  )
}
