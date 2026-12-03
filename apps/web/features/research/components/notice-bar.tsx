"use client"

import type { ComponentProps } from "react"
import type { NoticeCode, ReportNoticeDto } from "@buywise/dtos/research"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker"
import {
  AlertTriangleIcon,
  ClockIcon,
  InfoIcon,
  ShieldAlertIcon,
} from "lucide-react"

const NOTICE_META: Record<
  NoticeCode,
  {
    readonly title: string
    readonly fallbackMessage: string
    readonly icon: typeof AlertTriangleIcon
  }
> = {
  PRICES_UNDATED: {
    title: "Undated retailer prices",
    fallbackMessage:
      "Some store pages did not publish a price update date. Timestamps reflect when BuyWise last checked them.",
    icon: ClockIcon,
  },
  NO_LOCAL_LISTINGS: {
    title: "Local stock unverified",
    fallbackMessage:
      "Live local store stock wasn't verified automatically—check local retailers directly or paste a store URL to track it.",
    icon: InfoIcon,
  },
  HARD_CONSTRAINT_UNVERIFIED: {
    title: "Hard requirement unverified",
    fallbackMessage:
      "One or more required constraints could not be verified from available specifications.",
    icon: ShieldAlertIcon,
  },
  PRICE_RISE: {
    title: "Price above 30-day average",
    fallbackMessage:
      "Current lowest price is significantly higher than the recent 30-day average.",
    icon: AlertTriangleIcon,
  },
  STALE_DATA: {
    title: "Report may be stale",
    fallbackMessage:
      "This report has passed its freshness window. Refresh to check latest prices and stock.",
    icon: ClockIcon,
  },
  SOURCE_SKIPPED: {
    title: "Some sources skipped",
    fallbackMessage:
      "One or more external sources could not be reached during this run.",
    icon: InfoIcon,
  },
  LISTING_NEEDS_REVIEW: {
    title: "Variant match needs verification",
    fallbackMessage:
      "One or more seller listings have uncertain variant matching; verify the exact model on the store page.",
    icon: AlertTriangleIcon,
  },
  THIN_EVIDENCE: {
    title: "Limited evidence",
    fallbackMessage:
      "Few verified sources were available for this query; treat conclusions cautiously.",
    icon: InfoIcon,
  },
  VARIANT_UNCLEAR: {
    title: "Variant details unclear",
    fallbackMessage:
      "Listings may mix variants (such as 4G vs 5G or storage tiers); confirm the exact model on the box.",
    icon: AlertTriangleIcon,
  },
  SOURCE_PARTIAL: {
    title: "Partial source read",
    fallbackMessage:
      "One or more source pages were reachable, but structured price extraction failed.",
    icon: InfoIcon,
  },
  OUT_OF_SCOPE: {
    title: "Outside shopping scope",
    fallbackMessage:
      "BuyWise researches products to buy (prices, specs, reviews, and alternatives). Try asking a shopping question.",
    icon: InfoIcon,
  },
  META_HELP: {
    title: "How BuyWise works",
    fallbackMessage:
      "BuyWise verifies product prices, specs, reviews, and community discussions before giving a recommendation.",
    icon: InfoIcon,
  },
  CANNOT_PREDICT: {
    title: "Cannot predict future prices",
    fallbackMessage:
      "BuyWise cannot predict future sales without sufficient local price history.",
    icon: ClockIcon,
  },
  CANNOT_VERIFY: {
    title: "Cannot verify seller claim",
    fallbackMessage:
      "BuyWise cannot verify seller authenticity or specific unit IMEI/serial numbers.",
    icon: ShieldAlertIcon,
  },
}

type AlertVariant = NonNullable<ComponentProps<typeof Alert>["variant"]>

const NOTICE_VARIANT: Partial<Record<NoticeCode, AlertVariant>> = {
  PRICE_RISE: "warning",
  STALE_DATA: "warning",
  HARD_CONSTRAINT_UNVERIFIED: "warning",
  LISTING_NEEDS_REVIEW: "warning",
  VARIANT_UNCLEAR: "warning",
  NO_LOCAL_LISTINGS: "info",
  THIN_EVIDENCE: "info",
  OUT_OF_SCOPE: "info",
  CANNOT_PREDICT: "info",
  CANNOT_VERIFY: "info",
}

const COMPACT_NOTICE_CODES = new Set<NoticeCode>([
  "PRICES_UNDATED",
  "SOURCE_PARTIAL",
  "SOURCE_SKIPPED",
])

export interface NoticeBarProps {
  readonly notices: readonly ReportNoticeDto[]
}

export function NoticeBar({ notices }: NoticeBarProps) {
  if (notices.length === 0) {
    return null
  }

  const alertNotices = notices.filter((n) => !COMPACT_NOTICE_CODES.has(n.code))
  const compactNotices = notices.filter((n) => COMPACT_NOTICE_CODES.has(n.code))

  return (
    <div className="flex flex-col gap-2">
      {alertNotices.map((notice) => {
        const meta = NOTICE_META[notice.code]
        const Icon = meta.icon
        return (
          <Alert
            key={notice.code}
            variant={NOTICE_VARIANT[notice.code] ?? "default"}
          >
            <Icon aria-hidden="true" />
            <AlertTitle>{meta.title}</AlertTitle>
            <AlertDescription>
              {notice.message ?? meta.fallbackMessage}
            </AlertDescription>
          </Alert>
        )
      })}
      {compactNotices.map((notice) => {
        const meta = NOTICE_META[notice.code]
        const Icon = meta.icon
        return (
          <Marker key={notice.code}>
            <MarkerIcon>
              <Icon aria-hidden="true" />
            </MarkerIcon>
            <MarkerContent>
              {notice.message ?? meta.fallbackMessage}
            </MarkerContent>
          </Marker>
        )
      })}
    </div>
  )
}
