import { z } from "zod"
import {
  type CreatePriceAlertDto,
  type ListNotificationsQueryDto,
  type ListPriceAlertsQueryDto,
  type NotificationDto,
  NotificationListResponseSchema,
  NotificationSchema,
  type PriceAlertDto,
  PriceAlertListResponseSchema,
  PriceAlertSchema,
  type PushSubscriptionCreateDto,
  type PushSubscriptionDto,
  type PushSubscriptionListResponseDto,
  PushSubscriptionListResponseSchema,
  PushSubscriptionSchema,
  type UnreadCountResponseDto,
  UnreadCountResponseSchema,
  type UpdatePriceAlertDto,
  type VapidPublicKeyResponseDto,
  VapidPublicKeyResponseSchema,
} from "@buywise/dtos/alerts"

import { API_ROUTES } from "@/constants/api-routes"
import { apiClient } from "@/lib/api-client"

const EmptyVoidSchema = z.undefined()

export function listPriceAlerts(query?: Partial<ListPriceAlertsQueryDto>) {
  const params = new URLSearchParams()
  if (query?.limit) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  if (query?.status) params.set("status", query.status)
  const qs = params.toString()
  return apiClient(
    qs ? `${API_ROUTES.ME_ALERTS}?${qs}` : API_ROUTES.ME_ALERTS,
    { schema: PriceAlertListResponseSchema }
  )
}

export function createPriceAlert(payload: {
  readonly input: CreatePriceAlertDto
  readonly idempotencyKey: string
}): Promise<PriceAlertDto> {
  return apiClient(API_ROUTES.ME_ALERTS, {
    method: "POST",
    body: payload.input,
    idempotencyKey: payload.idempotencyKey,
    schema: PriceAlertSchema,
  })
}

export function updatePriceAlert(
  id: string,
  input: UpdatePriceAlertDto
): Promise<PriceAlertDto> {
  return apiClient(API_ROUTES.ME_ALERT_BY_ID(id), {
    method: "PATCH",
    body: input,
    schema: PriceAlertSchema,
  })
}

export function deletePriceAlert(id: string): Promise<undefined> {
  return apiClient(API_ROUTES.ME_ALERT_BY_ID(id), {
    method: "DELETE",
    schema: EmptyVoidSchema,
  })
}

export function pausePriceAlert(id: string): Promise<PriceAlertDto> {
  return apiClient(API_ROUTES.ME_ALERT_PAUSE(id), {
    method: "POST",
    schema: PriceAlertSchema,
  })
}

export function resumePriceAlert(id: string): Promise<PriceAlertDto> {
  return apiClient(API_ROUTES.ME_ALERT_RESUME(id), {
    method: "POST",
    schema: PriceAlertSchema,
  })
}

export function listNotifications(query?: Partial<ListNotificationsQueryDto>) {
  const params = new URLSearchParams()
  if (query?.limit) params.set("limit", String(query.limit))
  if (query?.cursor) params.set("cursor", query.cursor)
  if (query?.unreadOnly !== undefined) {
    params.set("unreadOnly", String(query.unreadOnly))
  }
  const qs = params.toString()
  return apiClient(
    qs ? `${API_ROUTES.ME_NOTIFICATIONS}?${qs}` : API_ROUTES.ME_NOTIFICATIONS,
    { schema: NotificationListResponseSchema }
  )
}

export function getUnreadNotificationsCount(): Promise<UnreadCountResponseDto> {
  return apiClient(API_ROUTES.ME_NOTIFICATIONS_UNREAD_COUNT, {
    schema: UnreadCountResponseSchema,
  })
}

export function markNotificationRead(id: string): Promise<NotificationDto> {
  return apiClient(API_ROUTES.ME_NOTIFICATION_READ(id), {
    method: "POST",
    schema: NotificationSchema,
  })
}

export function markAllNotificationsRead(): Promise<undefined> {
  return apiClient(API_ROUTES.ME_NOTIFICATIONS_READ_ALL, {
    method: "POST",
    schema: EmptyVoidSchema,
  })
}

export function getVapidPublicKey(): Promise<VapidPublicKeyResponseDto> {
  return apiClient(API_ROUTES.ME_PUSH_SUBSCRIPTIONS_VAPID_KEY, {
    schema: VapidPublicKeyResponseSchema,
  })
}

export function listPushSubscriptions(): Promise<PushSubscriptionListResponseDto> {
  return apiClient(API_ROUTES.ME_PUSH_SUBSCRIPTIONS, {
    schema: PushSubscriptionListResponseSchema,
  })
}

export function upsertPushSubscription(
  input: PushSubscriptionCreateDto
): Promise<PushSubscriptionDto> {
  return apiClient(API_ROUTES.ME_PUSH_SUBSCRIPTIONS, {
    method: "POST",
    body: input,
    schema: PushSubscriptionSchema,
  })
}

export function deletePushSubscription(id: string): Promise<undefined> {
  return apiClient(API_ROUTES.ME_PUSH_SUBSCRIPTION_BY_ID(id), {
    method: "DELETE",
    schema: EmptyVoidSchema,
  })
}
