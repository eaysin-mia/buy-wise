"use client"

import Link from "next/link"
import type { MoneyDto } from "@buywise/dtos"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { ArrowRightIcon } from "lucide-react"

import { Money } from "@/components/money"
import { APP_ROUTES } from "@/constants/app-routes"

export type PricePosition = "CHEAPER" | "SIMILAR" | "UPGRADE"

export interface AlternativeCardProps {
  readonly slug: string
  readonly name: string
  readonly position: PricePosition
  readonly relationLabel?: string
  readonly currentPrice?: MoneyDto
  readonly priceDeltaMinor?: number
  readonly similarities?: readonly string[]
  readonly differences?: readonly string[]
  readonly tradeoff?: string
}

const POSITION_LABEL: Record<PricePosition, string> = {
  CHEAPER: "Cheaper alternative",
  SIMILAR: "Comparable option",
  UPGRADE: "Upgrade pick",
}

export function AlternativeCard({
  slug,
  name,
  position,
  relationLabel,
  currentPrice,
  priceDeltaMinor,
  similarities = [],
  differences = [],
  tradeoff,
}: AlternativeCardProps) {
  return (
    <Link href={APP_ROUTES.PRODUCT(slug)} className="group block">
      <Card className="h-full">
        <CardHeader>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{POSITION_LABEL[position]}</Badge>
            {relationLabel ? (
              <Badge variant="outline">{relationLabel}</Badge>
            ) : null}
          </div>
          <CardTitle>{name}</CardTitle>
          {currentPrice ? (
            <CardDescription className="flex items-center gap-2">
              <Money value={currentPrice} />
              {priceDeltaMinor !== undefined && priceDeltaMinor !== 0 ? (
                <span>
                  ({priceDeltaMinor > 0 ? "+" : ""}
                  {priceDeltaMinor} minor)
                </span>
              ) : null}
            </CardDescription>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-xs text-muted-foreground">
          {similarities.length > 0 ? (
            <p>
              <span className="font-medium text-foreground">Similar: </span>
              {similarities.slice(0, 2).join(", ")}
            </p>
          ) : null}
          {differences.length > 0 ? (
            <p>
              <span className="font-medium text-foreground">Different: </span>
              {differences.slice(0, 2).join(", ")}
            </p>
          ) : null}
          {tradeoff ? (
            <p>
              <span className="font-medium text-foreground">Trade-off: </span>
              {tradeoff}
            </p>
          ) : null}
        </CardContent>
        <CardFooter className="mt-auto justify-between">
          <span className="text-xs text-muted-foreground">View product</span>
          <ArrowRightIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
        </CardFooter>
      </Card>
    </Link>
  )
}
