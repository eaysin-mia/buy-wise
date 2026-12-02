import type {
  CreatePriceAlertDto,
  PushSubscriptionCreateDto,
  UpdatePriceAlertDto,
} from "@buywise/dtos/alerts"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { alertsKeys } from "@/features/alerts/hooks/queries"
import {
  createPriceAlert,
  deletePriceAlert,
  deletePushSubscription,
  markAllNotificationsRead,
  markNotificationRead,
  pausePriceAlert,
  resumePriceAlert,
  updatePriceAlert,
  upsertPushSubscription,
} from "@/features/alerts/lib/api"
import { meKeys } from "@/features/me/hooks/queries"

export function useCreatePriceAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      readonly input: CreatePriceAlertDto
      readonly idempotencyKey: string
    }) => createPriceAlert(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.all })
      void qc.invalidateQueries({ queryKey: meKeys.watchlist() })
    },
  })
}

export function useUpdatePriceAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      readonly id: string
      readonly input: UpdatePriceAlertDto
    }) => updatePriceAlert(payload.id, payload.input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.all })
    },
  })
}

export function useDeletePriceAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deletePriceAlert(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.all })
      void qc.invalidateQueries({ queryKey: meKeys.watchlist() })
    },
  })
}

export function usePausePriceAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => pausePriceAlert(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.all })
    },
  })
}

export function useResumePriceAlert() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => resumePriceAlert(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.all })
    },
  })
}

export function useMarkNotificationRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => markNotificationRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.notifications() })
      void qc.invalidateQueries({ queryKey: alertsKeys.unreadCount() })
    },
  })
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => markAllNotificationsRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.notifications() })
      void qc.invalidateQueries({ queryKey: alertsKeys.unreadCount() })
    },
  })
}

export function useUpsertPushSubscription() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: PushSubscriptionCreateDto) =>
      upsertPushSubscription(input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.pushSubscriptions() })
    },
  })
}

export function useDeletePushSubscription() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deletePushSubscription(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: alertsKeys.pushSubscriptions() })
    },
  })
}
