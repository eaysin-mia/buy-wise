"use client"

import { useState } from "react"
import Link from "next/link"
import type { CompareResponseDto } from "@buywise/dtos/catalog"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Field, FieldLabel } from "@workspace/ui/components/field"
import { Switch } from "@workspace/ui/components/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { XIcon } from "lucide-react"

import { Money } from "@/components/money"
import { UnverifiedNote } from "@/components/unverified-note"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { PriceStatusBadge } from "@/features/prices/components/price-status-badge"
import { cn } from "@/utils"

export interface ComparisonGridProps {
  readonly data: CompareResponseDto
  readonly onRemoveVariant?: (variantId: string) => void
}

export function ComparisonGrid({ data, onRemoveVariant }: ComparisonGridProps) {
  const [differencesOnly, setDifferencesOnly] = useState(false)

  const rows = differencesOnly
    ? data.specRows.filter((row) => row.hasDifference)
    : data.specRows

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span
          id="compare-grid-caption"
          className="text-sm text-muted-foreground"
        >
          Comparing {data.items.length} of 3 max variants ({data.country} /{" "}
          {data.currency})
        </span>
        <Field orientation="horizontal" className="w-fit">
          <Switch
            id="compare-differences-only"
            checked={differencesOnly}
            onCheckedChange={setDifferencesOnly}
          />
          <FieldLabel
            htmlFor="compare-differences-only"
            className="min-h-11 cursor-pointer items-center"
          >
            {MESSAGES.compare.differencesOnly}
          </FieldLabel>
        </Field>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="compare-grid-caption"
        className="max-h-[75vh] overflow-auto rounded-lg border"
      >
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              <TableHead className="sticky left-0 z-20 min-w-44 bg-background">
                Specification
              </TableHead>
              {data.items.map((item) => (
                <TableHead key={item.variant.id} className="min-w-56 align-top">
                  <div className="flex items-start justify-between gap-2 py-2">
                    <div className="flex flex-col gap-1">
                      <Link
                        href={APP_ROUTES.PRODUCT(item.product.slug)}
                        className="font-semibold text-foreground hover:underline"
                      >
                        {item.product.name}
                      </Link>
                      <span className="text-xs font-normal text-muted-foreground">
                        {item.variant.label}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {item.priceSummary?.currentLowest ? (
                          <Money
                            value={{
                              amountMinor:
                                item.priceSummary.currentLowest.priceMinor,
                              currency: item.priceSummary.currency,
                            }}
                          />
                        ) : (
                          <UnverifiedNote />
                        )}
                        {item.priceSummary ? (
                          <PriceStatusBadge status={item.priceSummary.status} />
                        ) : null}
                      </div>
                    </div>
                    {onRemoveVariant ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9 shrink-0"
                        aria-label={`Remove ${item.product.name}`}
                        onClick={() => onRemoveVariant(item.variant.id)}
                      >
                        <XIcon aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.key}
                className={cn(row.hasDifference && "bg-muted/30")}
              >
                <th
                  scope="row"
                  className="sticky left-0 bg-background p-3 text-left text-sm font-medium text-foreground"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{row.label}</span>
                    {row.hasDifference ? (
                      <Badge variant="secondary" className="text-[10px]">
                        Differs
                      </Badge>
                    ) : null}
                  </div>
                </th>
                {row.cells.map((cell) => (
                  <TableCell key={`${row.key}-${cell.variantId}`}>
                    {cell.spec ? (
                      <span>{cell.spec.display}</span>
                    ) : (
                      <UnverifiedNote />
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
