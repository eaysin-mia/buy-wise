import type {
  ListNotificationsQueryDto,
  ListPriceAlertsQueryDto,
} from "@buywise/dtos/alerts"
import { queryOptions, useQuery } from "@tanstack/react-query"

import {
  getUnreadNotificationsCount,
  listNotifications,
  listPriceAlerts,
} from "@/features/alerts/lib/api"

export const alertsKeys = {
  all: ["alerts"] as const,
  list: (query?: Partial<ListPriceAlertsQueryDto>) =>
    [...alertsKeys.all, "list", query ?? {}] as const,
  notifications: (query?: Partial<ListNotificationsQueryDto>) =>
    [...alertsKeys.all, "notifications", query ?? {}] as const,
  unreadCount: () => [...alertsKeys.all, "unreadCount"] as const,
}

export const priceAlertsQueryOptions = (
  query?: Partial<ListPriceAlertsQueryDto>
) =>
  queryOptions({
    queryKey: alertsKeys.list(query),
    queryFn: () => listPriceAlerts(query),
  })

export const notificationsQueryOptions = (
  query?: Partial<ListNotificationsQueryDto>
) =>
  queryOptions({
    queryKey: alertsKeys.notifications(query),
    queryFn: () => listNotifications(query),
  })

export const unreadCountQueryOptions = () =>
  queryOptions({
    queryKey: alertsKeys.unreadCount(),
    queryFn: () => getUnreadNotificationsCount(),
  })

export function usePriceAlerts(query?: Partial<ListPriceAlertsQueryDto>) {
  return useQuery(priceAlertsQueryOptions(query))
}

export function useNotifications(query?: Partial<ListNotificationsQueryDto>) {
  return useQuery(notificationsQueryOptions(query))
}

export function useUnreadNotificationsCount() {
  return useQuery(unreadCountQueryOptions())
}
