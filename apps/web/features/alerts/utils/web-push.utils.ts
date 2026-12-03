import type { PushSubscriptionCreateDto } from "@buywise/dtos/alerts"

export function isWebPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  )
}

export function getBrowserNotificationPermission():
  NotificationPermission | "unsupported" {
  if (!isWebPushSupported()) return "unsupported"
  return Notification.permission
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function getActiveBrowserPushEndpoint(): Promise<string | null> {
  if (!isWebPushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration("/sw.js")
  if (!registration) return null
  const existing = await registration.pushManager.getSubscription()
  return existing?.endpoint ?? null
}

export async function subscribeBrowserToWebPush(
  publicKey: string
): Promise<PushSubscriptionCreateDto> {
  if (!isWebPushSupported()) {
    throw new Error("Web push notifications are not supported in this browser")
  }

  const permission = await Notification.requestPermission()
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notification permission is blocked in browser settings"
        : "Notification permission was not granted"
    )
  }

  const registration = await navigator.serviceWorker.register("/sw.js", {
    scope: "/",
  })
  await navigator.serviceWorker.ready

  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    })
  }

  const json = subscription.toJSON()
  const p256dh = json.keys?.p256dh
  const auth = json.keys?.auth
  if (!json.endpoint || !p256dh || !auth) {
    throw new Error("Browser returned an incomplete push subscription")
  }

  return {
    endpoint: json.endpoint,
    keys: { p256dh, auth },
  }
}

export async function unsubscribeBrowserFromWebPush(): Promise<string | null> {
  if (!isWebPushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration("/sw.js")
  if (!registration) return null
  const subscription = await registration.pushManager.getSubscription()
  if (!subscription) return null
  const endpoint = subscription.endpoint
  await subscription.unsubscribe()
  return endpoint
}
