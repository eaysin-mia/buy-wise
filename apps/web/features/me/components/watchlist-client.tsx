"use client"

import { useState } from "react"
import Link from "next/link"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@workspace/ui/components/item"
import { Skeleton } from "@workspace/ui/components/skeleton"
import {
  BellPlusIcon,
  BookmarkIcon,
  PauseIcon,
  PlayIcon,
  Trash2Icon,
} from "lucide-react"

import { FreshnessStamp } from "@/components/freshness-stamp"
import { Money } from "@/components/money"
import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { AlertForm } from "@/features/alerts/components/alert-form"
import {
  useDeletePriceAlert,
  usePausePriceAlert,
  useResumePriceAlert,
} from "@/features/alerts/hooks/mutations"
import { usePriceAlerts } from "@/features/alerts/hooks/queries"
import { useDeleteSavedProduct } from "@/features/me/hooks/mutations"
import { useWatchlist } from "@/features/me/hooks/queries"
import { PriceStatusBadge } from "@/features/prices/components/price-status-badge"
import { ApiError } from "@/lib/api-errors"

export function WatchlistClient() {
  const watchlistQuery = useWatchlist()
  const alertsQuery = usePriceAlerts({ limit: 50 })
  const deleteSaved = useDeleteSavedProduct()
  const pauseAlert = usePausePriceAlert()
  const resumeAlert = useResumePriceAlert()
  const deleteAlert = useDeletePriceAlert()
  const [alertVariantId, setAlertVariantId] = useState<string | null>(null)

  if (watchlistQuery.isLoading || alertsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    )
  }

  const authErr = watchlistQuery.error ?? alertsQuery.error
  if (authErr) {
    const isForbidden =
      authErr instanceof ApiError && authErr.statusCode === 403
    return isForbidden ? (
      <EmptyState
        title="Sign in to view your watchlist"
        description="Saved products and price alerts require a registered account."
        action={
          <Button
            size="sm"
            render={<Link href={APP_ROUTES.SIGN_IN} />}
            nativeButton={false}
          >
            Sign in
          </Button>
        }
      />
    ) : (
      <ErrorState error={authErr} />
    )
  }

  const items = watchlistQuery.data?.items ?? []
  const alerts = alertsQuery.data?.items ?? []

  if (items.length === 0 && alerts.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-12">
        <Empty className="max-w-md border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookmarkIcon aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Your watchlist is empty</EmptyTitle>
            <EmptyDescription>
              Save products from search or product pages to track price changes
              and configure alerts.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              size="sm"
              render={<Link href={APP_ROUTES.SEARCH} />}
              nativeButton={false}
            >
              Browse products
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {items.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Tracked products ({items.length})
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <Card key={item.saved.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <CardTitle>
                        {item.productSlug ? (
                          <Link
                            href={APP_ROUTES.PRODUCT(item.productSlug)}
                            className="hover:underline"
                          >
                            {item.productName ?? item.saved.productId}
                          </Link>
                        ) : (
                          <span>
                            {item.productName ?? item.saved.productId}
                          </span>
                        )}
                      </CardTitle>
                      {item.variantLabel ? (
                        <CardDescription>{item.variantLabel}</CardDescription>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Remove from watchlist"
                      onClick={() => deleteSaved.mutate(item.saved.id)}
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.currentLowestMinor !== undefined && item.currency ? (
                      <Money
                        value={{
                          amountMinor: item.currentLowestMinor,
                          currency: item.currency,
                        }}
                      />
                    ) : null}
                    {item.priceStatus ? (
                      <PriceStatusBadge status={item.priceStatus} />
                    ) : null}
                    <FreshnessStamp lastCheckedAt={item.lastCheckedAt} />
                  </div>

                  <Dialog
                    open={alertVariantId === item.saved.variantId}
                    onOpenChange={(open) =>
                      setAlertVariantId(open ? item.saved.variantId : null)
                    }
                  >
                    <DialogTrigger
                      render={
                        <Button variant="outline" size="sm">
                          <BellPlusIcon
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          <span>Set alert</span>
                        </Button>
                      }
                    />
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Create price alert</DialogTitle>
                        <DialogDescription>
                          {item.productName ?? "Tracked product"}
                        </DialogDescription>
                      </DialogHeader>
                      <AlertForm
                        variantId={item.saved.variantId}
                        country={item.saved.country}
                        currency={item.currency ?? "BDT"}
                        onCreated={() => setAlertVariantId(null)}
                      />
                    </DialogContent>
                  </Dialog>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {alerts.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Price alerts ({alerts.length})
          </h2>
          <ItemGroup>
            {alerts.map((alert) => (
              <Item key={alert.id} variant="outline">
                <ItemContent>
                  <ItemTitle>
                    <Badge variant="outline">{alert.status}</Badge>
                    <span>{alert.type}</span>
                    {alert.targetPriceMinor !== undefined ? (
                      <Money
                        value={{
                          amountMinor: alert.targetPriceMinor,
                          currency: alert.currency,
                        }}
                      />
                    ) : alert.percentDrop !== undefined ? (
                      <span className="text-muted-foreground">
                        -{alert.percentDrop}%
                      </span>
                    ) : null}
                  </ItemTitle>
                  <ItemDescription>
                    {alert.mode} · {alert.channels.join(", ")}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>
                  {alert.status === "ACTIVE" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Pause alert"
                      onClick={() => pauseAlert.mutate(alert.id)}
                    >
                      <PauseIcon />
                    </Button>
                  ) : alert.status === "PAUSED" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Resume alert"
                      onClick={() => resumeAlert.mutate(alert.id)}
                    >
                      <PlayIcon />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Delete alert"
                    onClick={() => deleteAlert.mutate(alert.id)}
                  >
                    <Trash2Icon />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ) : null}
    </div>
  )
}
