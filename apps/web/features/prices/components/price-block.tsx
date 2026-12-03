import type { VariantPriceSummaryDto } from "@buywise/dtos/prices"
import { StatCard } from "@workspace/ui/components/stat-card"
import { TagIcon } from "lucide-react"

import { FreshnessStamp } from "@/components/freshness-stamp"
import { Money } from "@/components/money"
import { PriceStatusBadge } from "@/features/prices/components/price-status-badge"
import { UnverifiedNote } from "@/components/unverified-note"

export interface PriceBlockProps {
  readonly summary: VariantPriceSummaryDto | null
  readonly isLoading?: boolean
  readonly className?: string
}

export function PriceBlock({
  summary,
  isLoading = false,
  className,
}: PriceBlockProps) {
  if (!summary && !isLoading) {
    return (
      <StatCard
        title="Current Lowest Price"
        value={<UnverifiedNote />}
        description="No verified active offers found yet."
        icon={<TagIcon aria-hidden="true" />}
        className={className}
      />
    )
  }

  const d30Change = summary?.changePct.d30
  const trendDirection =
    d30Change === undefined || d30Change === 0
      ? "neutral"
      : d30Change < 0
        ? "down"
        : "up"

  return (
    <StatCard
      title="Current Lowest Price"
      isLoading={isLoading}
      value={
        summary?.currentLowest ? (
          <Money
            value={{
              amountMinor: summary.currentLowest.priceMinor,
              currency: summary.currency,
            }}
          />
        ) : (
          <UnverifiedNote />
        )
      }
      icon={<TagIcon aria-hidden="true" />}
      trend={
        d30Change !== undefined
          ? {
              value: `${d30Change > 0 ? "+" : ""}${d30Change}%`,
              direction: trendDirection,
              label: "vs 30d avg",
            }
          : undefined
      }
      action={
        summary ? <PriceStatusBadge status={summary.status} /> : undefined
      }
      description={
        summary
          ? `${summary.inStockOfferCount} in-stock offers (${summary.offerCount} total)`
          : undefined
      }
      footer={
        summary ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {summary.allTime.lowestMinor !== undefined ? (
                <>
                  All-time low:{" "}
                  <Money
                    value={{
                      amountMinor: summary.allTime.lowestMinor,
                      currency: summary.currency,
                    }}
                  />
                </>
              ) : (
                "All-time low pending"
              )}
            </span>
            <FreshnessStamp lastCheckedAt={summary.lastObservedAt} />
          </div>
        ) : undefined
      }
      className={className}
    />
  )
}
