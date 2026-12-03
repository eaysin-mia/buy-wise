import type { ListingFlagItemDto } from "@buywise/dtos/listings"
import { Badge } from "@workspace/ui/components/badge"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover"
import { AlertTriangleIcon, InfoIcon } from "lucide-react"

import { cn } from "@/utils"

const FLAG_LABELS: Record<ListingFlagItemDto["code"], string> = {
  UNUSUALLY_LOW_PRICE: "Unusually low price",
  UNUSUALLY_HIGH_PRICE: "Above typical price",
  SPEC_MISMATCH: "Spec mismatch",
  VARIANT_MISMATCH: "Variant mismatch",
  REGION_MISMATCH: "Region mismatch",
  SELLER_IDENTITY_UNCLEAR: "Seller identity unclear",
  USED_OR_REFURBISHED: "Open-box / Refurbished / Used",
  MISSING_WARRANTY: "Warranty unconfirmed",
  ABNORMAL_LISTING_DATA: "Check listing details",
  PRICE_PARSE_ANOMALY: "Check listed price",
  INFLATED_LIST_PRICE: "Inflated list price",
}

export interface ListingFlagProps {
  readonly flag: ListingFlagItemDto
  readonly className?: string
}

export function ListingFlag({ flag, className }: ListingFlagProps) {
  const isWarning = flag.severity === "WARNING"
  const label = FLAG_LABELS[flag.code]

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn("inline-flex items-center rounded-md", className)}
          >
            <Badge
              variant={isWarning ? "destructive" : "outline"}
              className="gap-1 font-normal"
            >
              {isWarning ? (
                <AlertTriangleIcon
                  data-icon="inline-start"
                  aria-hidden="true"
                />
              ) : (
                <InfoIcon data-icon="inline-start" aria-hidden="true" />
              )}
              <span>{label}</span>
            </Badge>
          </button>
        }
      />
      <PopoverContent className="flex w-72 flex-col gap-1.5" align="start">
        <span className="text-xs font-medium text-foreground">{label}</span>
        <p className="text-xs text-muted-foreground">
          {flag.detail ??
            "Check seller listing details directly before buying."}
        </p>
      </PopoverContent>
    </Popover>
  )
}
