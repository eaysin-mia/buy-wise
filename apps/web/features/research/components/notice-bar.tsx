"use client"

import type { NoticeCode, ReportNoticeDto } from "@buywise/dtos/research"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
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
    title: "No active local listings",
    fallbackMessage:
      "No active local seller listings were found for this query.",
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
}

export interface NoticeBarProps {
  readonly notices: readonly ReportNoticeDto[]
}

export function NoticeBar({ notices }: NoticeBarProps) {
  if (notices.length === 0) {
    return null
  }

  return (
    <div className="flex flex-col gap-2">
      {notices.map((notice) => {
        const meta = NOTICE_META[notice.code]
        const Icon = meta.icon
        return (
          <Alert key={notice.code} variant="default">
            <Icon aria-hidden="true" />
            <AlertTitle>{meta.title}</AlertTitle>
            <AlertDescription>
              {notice.message ?? meta.fallbackMessage}
            </AlertDescription>
          </Alert>
        )
      })}
    </div>
  )
}
