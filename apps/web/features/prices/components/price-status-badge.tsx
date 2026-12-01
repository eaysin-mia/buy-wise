import type { PriceStatus } from "@buywise/dtos"
import { Badge } from "@workspace/ui/components/badge"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  HelpCircleIcon,
  MinusIcon,
  TrendingDownIcon,
} from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { cn } from "@/utils"

export interface PriceStatusBadgeProps {
  readonly status: PriceStatus
  readonly className?: string
}

const STATUS_STYLE: Record<PriceStatus, string> = {
  AT_HISTORICAL_LOW: "border-price-historical-low/40 text-price-historical-low",
  NEAR_LOW: "border-price-near-low/40 text-price-near-low",
  TYPICAL: "border-price-typical/40 text-price-typical",
  ABOVE_TYPICAL: "border-price-above/40 text-price-above",
  INSUFFICIENT_DATA: "border-price-unknown/40 text-price-unknown",
}

function StatusIcon({ status }: { readonly status: PriceStatus }) {
  switch (status) {
    case "AT_HISTORICAL_LOW":
      return <ArrowDownIcon data-icon="inline-start" aria-hidden="true" />
    case "NEAR_LOW":
      return <TrendingDownIcon data-icon="inline-start" aria-hidden="true" />
    case "TYPICAL":
      return <MinusIcon data-icon="inline-start" aria-hidden="true" />
    case "ABOVE_TYPICAL":
      return <ArrowUpIcon data-icon="inline-start" aria-hidden="true" />
    case "INSUFFICIENT_DATA":
      return <HelpCircleIcon data-icon="inline-start" aria-hidden="true" />
  }
}

export function PriceStatusBadge({ status, className }: PriceStatusBadgeProps) {
  return (
    <Badge variant="outline" className={cn(STATUS_STYLE[status], className)}>
      <StatusIcon status={status} />
      <span>{MESSAGES.priceStatus[status]}</span>
    </Badge>
  )
}
