import * as React from "react"
import { cn } from "cn"
import { MinusIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react"

import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Skeleton } from "@workspace/ui/components/skeleton"

export type StatTrendDirection = "up" | "down" | "neutral"

export interface StatTrend {
  value: React.ReactNode
  direction?: StatTrendDirection
  label?: React.ReactNode
}

export interface StatCardProps extends Omit<
  React.ComponentProps<typeof Card>,
  "title"
> {
  title: React.ReactNode
  value: React.ReactNode
  description?: React.ReactNode
  icon?: React.ReactNode
  trend?: StatTrend
  action?: React.ReactNode
  chart?: React.ReactNode
  footer?: React.ReactNode
  href?: string
  isLoading?: boolean
}

const trendVariantMap: Record<
  StatTrendDirection,
  "success" | "destructive" | "secondary"
> = {
  up: "success",
  down: "destructive",
  neutral: "secondary",
}

function StatTrendBadge({
  value,
  direction = "neutral",
  className,
}: {
  value: React.ReactNode
  direction?: StatTrendDirection
  className?: string
}) {
  const Icon =
    direction === "up"
      ? TrendingUpIcon
      : direction === "down"
        ? TrendingDownIcon
        : MinusIcon

  return (
    <Badge
      variant={trendVariantMap[direction]}
      className={cn("tabular-nums", className)}
    >
      <Icon data-icon="inline-start" />
      {value}
    </Badge>
  )
}

function StatCard({
  title,
  value,
  description,
  icon,
  trend,
  action,
  chart,
  footer,
  href,
  isLoading = false,
  size = "default",
  className,
  onClick,
  ...props
}: StatCardProps) {
  const hasFooter = Boolean(footer || trend?.label)
  const isInteractive = Boolean(href || onClick)

  const card = (
    <Card
      size={size}
      onClick={onClick}
      className={cn(
        "h-full justify-between gap-3",
        isInteractive && "cursor-pointer transition-colors hover:bg-muted/30",
        className
      )}
      {...props}
    >
      <CardHeader className="items-center">
        <CardDescription className="text-sm font-medium text-muted-foreground group-data-[size=sm]/card:text-xs">
          {title}
        </CardDescription>
        {(action || icon) && (
          <CardAction className="flex items-center gap-2 text-muted-foreground">
            {action}
            {icon && (
              <span className="flex size-8 items-center justify-center rounded-lg border border-border/50 bg-muted/40 text-muted-foreground [&_svg]:size-4 [&_svg]:shrink-0">
                {icon}
              </span>
            )}
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-2">
        {isLoading ? (
          <Skeleton className="h-7 w-28" />
        ) : (
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-2xl leading-none font-semibold tracking-tight tabular-nums group-data-[size=sm]/card:text-xl">
              {value}
            </CardTitle>
            {trend && (
              <StatTrendBadge value={trend.value} direction={trend.direction} />
            )}
          </div>
        )}

        {chart && (isLoading ? <Skeleton className="h-12 w-full" /> : chart)}

        {description &&
          (isLoading ? (
            <Skeleton className="h-4 w-40" />
          ) : (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          ))}
      </CardContent>

      {hasFooter && (
        <CardFooter className="justify-between gap-2 py-2.5 text-xs text-muted-foreground">
          {isLoading ? (
            <Skeleton className="h-4 w-36" />
          ) : (
            (footer ?? <span>{trend?.label}</span>)
          )}
        </CardFooter>
      )}
    </Card>
  )

  if (href) {
    return (
      <a
        href={href}
        className="block h-full rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {card}
      </a>
    )
  }

  return card
}

function StatCardGrid({
  columns = 4,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  columns?: 2 | 3 | 4
}) {
  const gridCols = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 lg:grid-cols-4",
  }[columns]

  return (
    <div
      data-slot="stat-card-grid"
      className={cn("grid grid-cols-1 gap-4", gridCols, className)}
      {...props}
    />
  )
}

export { StatCard, StatCardGrid, StatTrendBadge }
