import type {
  SaveProductDto,
  UpdateSavedProductDto,
  UpsertUserPreferenceDto,
} from "@buywise/dtos/me"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { meKeys } from "@/features/me/hooks/queries"
import {
  deleteSavedProduct,
  saveProduct,
  updateSavedProduct,
  upsertPreferences,
} from "@/features/me/lib/api"

export function useUpsertPreferences() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: UpsertUserPreferenceDto) => upsertPreferences(input),
    onSuccess: (updated) => {
      qc.setQueryData(meKeys.preferences(), updated)
    },
  })
}

export function useSaveProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      readonly input: SaveProductDto
      readonly idempotencyKey: string
    }) => saveProduct(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: meKeys.all })
    },
  })
}

export function useUpdateSavedProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      readonly id: string
      readonly input: UpdateSavedProductDto
    }) => updateSavedProduct(payload.id, payload.input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: meKeys.all })
    },
  })
}

export function useDeleteSavedProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteSavedProduct(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: meKeys.all })
    },
  })
}
