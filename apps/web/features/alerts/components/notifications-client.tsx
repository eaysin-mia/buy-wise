"use client"

import Link from "next/link"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { NotificationAlert } from "@workspace/ui/components/notification-alert"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { BellIcon, CheckCheckIcon, CheckIcon } from "lucide-react"

import { EmptyState, ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { WebPushStatusBanner } from "@/features/alerts/components/web-push-status-banner"
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
} from "@/features/alerts/hooks/mutations"
import { useNotifications } from "@/features/alerts/hooks/queries"
import { ApiError } from "@/lib/api-errors"

export function NotificationsClient() {
  const listQuery = useNotifications({ limit: 30 })
  const markRead = useMarkNotificationRead()
  const markAllRead = useMarkAllNotificationsRead()

  if (listQuery.isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    )
  }

  if (listQuery.error) {
    const isForbidden =
      listQuery.error instanceof ApiError && listQuery.error.statusCode === 403
    return (
      <div className="mx-auto w-full max-w-2xl">
        {isForbidden ? (
          <EmptyState
            title="Sign in to view notifications"
            description="In-app notifications require a registered account."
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
          <ErrorState error={listQuery.error} />
        )}
      </div>
    )
  }

  const items = listQuery.data?.items ?? []

  if (items.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        <WebPushStatusBanner />
        <div className="flex flex-1 items-center justify-center py-12">
          <Empty className="max-w-md border-0">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BellIcon aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No notifications yet</EmptyTitle>
              <EmptyDescription>
                Price drops, target hits, and back-in-stock alerts appear here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    )
  }

  const hasUnread = items.some((n) => !n.readAt)

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <WebPushStatusBanner />

      {hasUnread ? (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={markAllRead.isPending}
            onClick={() => markAllRead.mutate()}
          >
            <CheckCheckIcon data-icon="inline-start" aria-hidden="true" />
            <span>Mark all read</span>
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-3">
        {items.map((item) => (
          <NotificationAlert
            key={item.id}
            variant={!item.readAt ? "info" : "default"}
            icon={<BellIcon aria-hidden="true" />}
            title={item.title}
            badge={!item.readAt ? <Badge variant="default">New</Badge> : null}
            description={`${item.body} · ${new Date(item.createdAt).toLocaleString()}`}
            action={
              !item.readAt ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => markRead.mutate(item.id)}
                >
                  <CheckIcon data-icon="inline-start" aria-hidden="true" />
                  <span>Mark read</span>
                </Button>
              ) : undefined
            }
          />
        ))}
      </div>
    </div>
  )
}
