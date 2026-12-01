"use client"

import { useMemo, useState } from "react"
import type { PublicListingItemDto } from "@buywise/dtos/listings"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { ExternalLinkIcon } from "lucide-react"

import { AffiliateDisclosure } from "@/features/listings/components/affiliate-disclosure"
import { FreshnessStamp } from "@/components/freshness-stamp"
import { ListingFlag } from "@/features/listings/components/listing-flag"
import { Money } from "@/components/money"
import { EmptyState } from "@/components/state-feedback"
import { MESSAGES } from "@/constants/messages"

export interface SellerTableProps {
  readonly listings: readonly PublicListingItemDto[]
  readonly title?: string
}

export function SellerTable({
  listings,
  title = "Where to Buy",
}: SellerTableProps) {
  const [sortBy, setSortBy] = useState<"price" | "total">("price")
  const hasAffiliate = listings.some((item) => item.isAffiliate)

  const sortedListings = useMemo(() => {
    const copy = [...listings]
    copy.sort((a, b) => {
      const aVal =
        sortBy === "total"
          ? (a.current.estimatedTotalMinor ?? a.current.priceMinor ?? Infinity)
          : (a.current.priceMinor ?? Infinity)
      const bVal =
        sortBy === "total"
          ? (b.current.estimatedTotalMinor ?? b.current.priceMinor ?? Infinity)
          : (b.current.priceMinor ?? Infinity)
      return aVal - bVal
    })
    return copy
  }, [listings, sortBy])

  return (
    <Card>
      <CardHeader>
        <CardTitle id="seller-table-caption">{title}</CardTitle>
        <CardDescription>
          Sorted objectively by price. Affiliate links never affect ranking.
        </CardDescription>
        <CardAction>
          <ToggleGroup
            value={[sortBy]}
            onValueChange={(next) => {
              const picked = next[0] as "price" | "total" | undefined
              if (picked) {
                setSortBy(picked)
              }
            }}
          >
            <ToggleGroupItem value="price" className="min-h-9 px-2.5">
              Item price
            </ToggleGroupItem>
            <ToggleGroupItem value="total" className="min-h-9 px-2.5">
              Est. total
            </ToggleGroupItem>
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {hasAffiliate ? <AffiliateDisclosure /> : null}
        {sortedListings.length === 0 ? (
          <EmptyState
            title="No active offers yet"
            description="No verified seller offers are currently cached for this variant."
          />
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="seller-table-caption"
            className="overflow-x-auto rounded-md border"
          >
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Offer</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Checked</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sortedListings.map((item) => {
                  const amountMinor =
                    sortBy === "total"
                      ? (item.current.estimatedTotalMinor ??
                        item.current.priceMinor)
                      : item.current.priceMinor
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span className="max-w-64 truncate font-medium text-foreground">
                            {item.title}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-[11px]">
                              {item.condition}
                            </Badge>
                            {item.flags.map((flag) => (
                              <ListingFlag
                                key={`${item.id}-${flag.code}`}
                                flag={flag}
                              />
                            ))}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <Money
                            value={{ amountMinor, currency: item.currency }}
                            withShipping={
                              sortBy === "total" &&
                              item.current.estimatedTotalMinor !== undefined
                            }
                          />
                          <span className="text-xs text-muted-foreground">
                            {item.current.availability.replaceAll("_", " ")}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <FreshnessStamp lastCheckedAt={item.lastCheckedAt} />
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          className="min-h-11"
                          nativeButton={false}
                          render={
                            <a
                              href={item.outPath}
                              target="_blank"
                              rel={
                                item.isAffiliate
                                  ? "noopener noreferrer sponsored"
                                  : "noopener noreferrer"
                              }
                            />
                          }
                        >
                          <span>{MESSAGES.common.visitStore}</span>
                          <ExternalLinkIcon
                            data-icon="inline-end"
                            aria-hidden="true"
                          />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
