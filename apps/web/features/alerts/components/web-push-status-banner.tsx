"use client"

import { useEffect, useState } from "react"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { NotificationAlert } from "@workspace/ui/components/notification-alert"
import { Spinner } from "@workspace/ui/components/spinner"
import { BellOffIcon, BellRingIcon } from "lucide-react"

import {
  useDeletePushSubscription,
  useUpsertPushSubscription,
} from "@/features/alerts/hooks/mutations"
import {
  usePushSubscriptions,
  useVapidPublicKey,
} from "@/features/alerts/hooks/queries"
import {
  getActiveBrowserPushEndpoint,
  getBrowserNotificationPermission,
  isWebPushSupported,
  subscribeBrowserToWebPush,
  unsubscribeBrowserFromWebPush,
} from "@/features/alerts/utils/web-push.utils"

export interface WebPushStatusBannerProps {
  readonly compact?: boolean
}

export function WebPushStatusBanner({
  compact = false,
}: WebPushStatusBannerProps) {
  const vapidQuery = useVapidPublicKey()
  const subsQuery = usePushSubscriptions()
  const subscribeMutation = useUpsertPushSubscription()
  const deleteMutation = useDeletePushSubscription()

  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default")
  const [browserEndpoint, setBrowserEndpoint] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    setPermission(getBrowserNotificationPermission())
    void getActiveBrowserPushEndpoint()
      .then((endpoint) => setBrowserEndpoint(endpoint))
      .catch(() => setBrowserEndpoint(null))
  }, [])

  if (vapidQuery.isLoading || subsQuery.isLoading) {
    return null
  }

  const supported = isWebPushSupported()
  const configured = vapidQuery.data?.configured ?? false
  const publicKey = vapidQuery.data?.publicKey ?? null

  if (!supported) {
    return (
      <NotificationAlert
        variant="warning"
        framed={!compact}
        icon={<BellOffIcon aria-hidden="true" />}
        title="Web push unavailable"
        description="This browser does not support service-worker push notifications."
      />
    )
  }

  if (!configured || !publicKey) {
    return (
      <NotificationAlert
        variant="info"
        framed={!compact}
        icon={<BellOffIcon aria-hidden="true" />}
        title="Web push not configured on server"
        description="VAPID keys are not set yet. In-app and email alerts continue working normally."
      />
    )
  }

  if (permission === "denied") {
    return (
      <NotificationAlert
        variant="warning"
        framed={!compact}
        icon={<BellOffIcon aria-hidden="true" />}
        title="Browser notifications blocked"
        description="Allow notifications for this site in your browser settings to receive push alerts."
      />
    )
  }

  const activeSub = (subsQuery.data?.items ?? []).find(
    (s) => browserEndpoint && s.endpoint === browserEndpoint
  )
  const isBusy = subscribeMutation.isPending || deleteMutation.isPending

  const handleEnable = async () => {
    setLocalError(null)
    try {
      const payload = await subscribeBrowserToWebPush(publicKey)
      await subscribeMutation.mutateAsync(payload)
      setPermission(getBrowserNotificationPermission())
      setBrowserEndpoint(payload.endpoint)
    } catch (err) {
      setPermission(getBrowserNotificationPermission())
      setLocalError(
        err instanceof Error ? err.message : "Failed to enable web push"
      )
    }
  }

  const handleDisable = async () => {
    setLocalError(null)
    try {
      await unsubscribeBrowserFromWebPush()
      if (activeSub) {
        await deleteMutation.mutateAsync(activeSub.id)
      }
      setBrowserEndpoint(null)
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : "Failed to disable web push"
      )
    }
  }

  if (activeSub) {
    return (
      <NotificationAlert
        variant="success"
        framed={!compact}
        icon={<BellRingIcon aria-hidden="true" />}
        title="Browser push enabled"
        badge={<Badge variant="secondary">Active</Badge>}
        description={
          localError ??
          "This browser is subscribed to instant price drop and back-in-stock alerts."
        }
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => void handleDisable()}
          >
            {isBusy ? <Spinner data-icon="inline-start" /> : null}
            <span>Disable</span>
          </Button>
        }
      />
    )
  }

  return (
    <NotificationAlert
      variant={localError ? "destructive" : "info"}
      framed={!compact}
      icon={<BellRingIcon aria-hidden="true" />}
      title="Enable browser push alerts"
      description={
        localError ??
        "Get instant notifications on this device when tracked prices drop."
      }
      action={
        <Button
          type="button"
          size="sm"
          disabled={isBusy}
          onClick={() => void handleEnable()}
        >
          {isBusy ? <Spinner data-icon="inline-start" /> : null}
          <span>Enable push</span>
        </Button>
      }
    />
  )
}
