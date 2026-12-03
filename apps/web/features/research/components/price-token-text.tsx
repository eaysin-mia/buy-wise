"use client"

import type { ReportPriceSnapshotItemDto } from "@buywise/dtos/research"
import { Badge } from "@workspace/ui/components/badge"

import { FreshnessStamp } from "@/components/freshness-stamp"
import { Money } from "@/components/money"

const TOKEN_PATTERN = /(\{\{(?:money|count|spec):[\w:-]+\}\})/g

export interface PriceTokenTextProps {
  readonly text: string
  readonly priceSnapshot?: readonly ReportPriceSnapshotItemDto[]
}

export function PriceTokenText({
  text,
  priceSnapshot = [],
}: PriceTokenTextProps) {
  const parts = text.split(TOKEN_PATTERN)
  if (parts.length === 1) {
    return <span>{text}</span>
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {parts.map((part, idx) => {
        if (!part.startsWith("{{") || !part.endsWith("}}")) {
          return part ? <span key={idx}>{part}</span> : null
        }

        const inner = part.slice(2, -2)
        const colonIdx = inner.indexOf(":")
        const kind = colonIdx >= 0 ? inner.slice(0, colonIdx) : ""
        const target = colonIdx >= 0 ? inner.slice(colonIdx + 1) : inner

        if (kind === "money") {
          const snap = priceSnapshot.find((s) => s.listingId === target)
          if (snap) {
            return (
              <span
                key={idx}
                className="inline-flex items-center gap-1 font-medium"
              >
                <Money
                  value={{
                    amountMinor: snap.priceMinor,
                    currency: snap.currency,
                  }}
                />
                <FreshnessStamp lastCheckedAt={snap.observedAt} />
              </span>
            )
          }
        }

        return (
          <Badge key={idx} variant="secondary" className="font-normal">
            {target}
          </Badge>
        )
      })}
    </span>
  )
}
