import type { ResolvedSpecDto, SpecValueDto } from "@buywise/dtos/catalog"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { ScaleIcon } from "lucide-react"

import { MESSAGES } from "@/constants/messages"

function formatSpecValue(val?: SpecValueDto): string {
  if (!val) return MESSAGES.common.unverified
  if (val.valueNumber !== undefined) {
    return `${val.valueNumber}${val.unit ? ` ${val.unit}` : ""}`
  }
  if (val.valueBool !== undefined) {
    return val.valueBool ? "Yes" : "No"
  }
  return val.valueText ?? MESSAGES.common.unverified
}

export interface SpecConflictProps {
  readonly spec: ResolvedSpecDto
  readonly label?: string
}

export function SpecConflict({ spec, label }: SpecConflictProps) {
  if (spec.status !== "CONFLICTING") {
    return null
  }

  return (
    <Alert>
      <ScaleIcon aria-hidden="true" />
      <AlertTitle>
        {MESSAGES.product.specConflictPrefix} {label ?? spec.key}
      </AlertTitle>
      <AlertDescription className="flex flex-wrap gap-3 text-xs">
        <span>
          <strong>{MESSAGES.product.claimedLabel}:</strong>{" "}
          {formatSpecValue(spec.claimed)}
        </span>
        <span>
          <strong>{MESSAGES.product.measuredLabel}:</strong>{" "}
          {formatSpecValue(spec.measured)}
        </span>
      </AlertDescription>
    </Alert>
  )
}
