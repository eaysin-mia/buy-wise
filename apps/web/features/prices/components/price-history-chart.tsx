"use client"

import type {
  PriceHistoryRange,
  PriceHistoryResponseDto,
  VariantPriceSummaryDto,
} from "@buywise/dtos/prices"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@workspace/ui/components/chart"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"

import { UnverifiedNote } from "@/components/unverified-note"
import { MESSAGES } from "@/constants/messages"
import { formatMoney, fromMinorUnits } from "@/utils/format-money"

const RANGES: readonly PriceHistoryRange[] = ["30d", "90d", "365d", "all"]

const chartConfig: ChartConfig = {
  minPrice: {
    label: "Lowest",
    color: "var(--chart-1)",
  },
  medianPrice: {
    label: "Median",
    color: "var(--chart-2)",
  },
}

export interface PriceHistoryChartProps {
  readonly history?: PriceHistoryResponseDto | null
  readonly summary?: VariantPriceSummaryDto | null
  readonly range: PriceHistoryRange
  readonly onRangeChange?: (range: PriceHistoryRange) => void
}

export function PriceHistoryChart({
  history,
  summary,
  range,
  onRangeChange,
}: PriceHistoryChartProps) {
  const insufficient =
    !history ||
    history.points.length === 0 ||
    summary?.status === "INSUFFICIENT_DATA"

  const currency = history?.currency ?? summary?.currency ?? "BDT"
  const data = (history?.points ?? []).map((point) => ({
    date: new Date(point.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    minPrice: fromMinorUnits(point.minPriceMinor, currency),
    medianPrice: fromMinorUnits(point.medianPriceMinor, currency),
  }))

  const lowestPoint = history?.points.reduce(
    (min, p) => (p.minPriceMinor < min.minPriceMinor ? p : min),
    history.points[0]!
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Price History</CardTitle>
        <CardDescription>
          {lowestPoint ? (
            <>
              Lowest in {range}:{" "}
              {formatMoney({
                amountMinor: lowestPoint.minPriceMinor,
                currency,
              })}
            </>
          ) : (
            "Daily market price trend."
          )}
        </CardDescription>
        {onRangeChange ? (
          <CardAction>
            <ToggleGroup
              value={[range]}
              onValueChange={(next) => {
                const picked = next[0] as PriceHistoryRange | undefined
                if (picked) {
                  onRangeChange(picked)
                }
              }}
            >
              {RANGES.map((r) => (
                <ToggleGroupItem key={r} value={r} className="min-h-9 px-2.5">
                  {r.toUpperCase()}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        {insufficient ? (
          <div className="py-6">
            <UnverifiedNote label={MESSAGES.common.notEnoughHistory} />
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="min-h-64 w-full">
            <LineChart data={data}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis tickLine={false} axisLine={false} width={56} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                type="monotone"
                dataKey="minPrice"
                stroke="var(--color-minPrice)"
                strokeWidth={2}
                dot={false}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="medianPrice"
                stroke="var(--color-medianPrice)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                connectNulls={false}
              />
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
