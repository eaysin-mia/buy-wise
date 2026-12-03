import { Badge } from "@workspace/ui/components/badge"
import { AlertTriangleIcon, ClockIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"
import { cn } from "@/utils"

export interface FreshnessStampProps {
  readonly lastCheckedAt?: string | null
  readonly capturedAtKnown?: boolean
  readonly statedUpdatedAt?: string | null
  readonly className?: string
}

function getAgeState(isoDate: string): {
  readonly label: string
  readonly tier: "fresh" | "aging" | "stale"
} {
  const ts = Date.parse(isoDate)
  if (!Number.isFinite(ts)) {
    return { label: MESSAGES.common.unverified, tier: "stale" }
  }
  const diffMs = Math.max(0, Date.now() - ts)
  const diffHours = diffMs / (1000 * 60 * 60)

  let label: string
  if (diffHours < 1) {
    const mins = Math.max(1, Math.round(diffMs / 60_000))
    label = `${mins}m ago`
  } else if (diffHours < 24) {
    label = `${Math.round(diffHours)}h ago`
  } else {
    label = `${Math.round(diffHours / 24)}d ago`
  }

  if (diffHours <= 6) {
    return { label, tier: "fresh" }
  }
  if (diffHours <= 48) {
    return { label, tier: "aging" }
  }
  return { label, tier: "stale" }
}

const TIER_CLASS: Record<"fresh" | "aging" | "stale", string> = {
  fresh: "border-fresh/30 text-fresh",
  aging: "border-aging/40 text-aging",
  stale: "border-stale/40 text-stale",
}

export function FreshnessStamp({
  lastCheckedAt,
  capturedAtKnown,
  statedUpdatedAt,
  className,
}: FreshnessStampProps) {
  if (capturedAtKnown === false) {
    const statedAge = statedUpdatedAt ? getAgeState(statedUpdatedAt) : null
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1 border-aging/40 font-normal text-aging",
          className
        )}
        title={
          lastCheckedAt
            ? `Retailer date unknown · Checked ${new Date(lastCheckedAt).toLocaleString()}`
            : "Retailer date unknown"
        }
      >
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <span>{statedAge ? `stated ${statedAge.label}` : "unknown"}</span>
      </Badge>
    )
  }
  if (!lastCheckedAt) {
    return null
  }
  const { label, tier } = getAgeState(lastCheckedAt)

  return (
    <Badge
      variant="outline"
      className={cn("gap-1 font-normal", TIER_CLASS[tier], className)}
      title={new Date(lastCheckedAt).toLocaleString()}
    >
      {tier === "stale" ? (
        <AlertTriangleIcon data-icon="inline-start" aria-hidden="true" />
      ) : (
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
      )}
      <span>{label}</span>
    </Badge>
  )
}
