import type { MoneyDto } from "@buywise/dtos"

import { UnverifiedNote } from "@/components/unverified-note"
import { cn } from "@/utils"
import { formatMoney } from "@/utils/format-money"

export interface MoneyProps {
  readonly value?: MoneyDto | { amountMinor?: number; currency: string } | null
  readonly withShipping?: boolean
  readonly className?: string
}

export function Money({ value, withShipping = false, className }: MoneyProps) {
  if (!value || value.amountMinor === undefined) {
    return <UnverifiedNote className={className} />
  }

  return (
    <span className={cn("font-medium tabular-nums", className)}>
      {formatMoney({
        amountMinor: value.amountMinor,
        currency: value.currency,
      })}
      {withShipping ? (
        <span className="ml-1 text-xs font-normal text-muted-foreground">
          (est. total)
        </span>
      ) : null}
    </span>
  )
}
