"use client"

import type { ProductVariantDto } from "@buywise/dtos/catalog"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

export interface VariantPickerProps {
  readonly variants: readonly ProductVariantDto[]
  readonly selectedVariantId: string
  readonly onSelect: (variantId: string) => void
  readonly className?: string
}

export function VariantPicker({
  variants,
  selectedVariantId,
  onSelect,
  className,
}: VariantPickerProps) {
  if (variants.length <= 1) {
    return null
  }

  return (
    <div className={className}>
      <div className="flex flex-col gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          Variant
        </span>
        <ToggleGroup
          value={[selectedVariantId]}
          onValueChange={(next) => {
            const picked = next[0]
            if (picked) {
              onSelect(picked)
            }
          }}
          className="flex flex-wrap justify-start gap-2"
        >
          {variants.map((variant) => (
            <ToggleGroupItem
              key={variant.id}
              value={variant.id}
              disabled={variant.status !== "ACTIVE"}
              className="min-h-11 px-3"
            >
              {variant.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
    </div>
  )
}
