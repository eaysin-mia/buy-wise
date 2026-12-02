import type {
  CreateResearchDto,
  CreateResearchMessageDto,
  SubmitClarificationDto,
  SubmitResearchFeedbackDto,
} from "@buywise/dtos/research"
import { useMutation, useQueryClient } from "@tanstack/react-query"

import { researchKeys } from "@/features/research/hooks/queries"
import {
  askResearchFollowUp,
  cancelResearchSession,
  clarifyResearch,
  deleteResearchSession,
  regenerateResearch,
  shareResearchSession,
  startResearch,
  submitResearchFeedback,
  unshareResearchSession,
} from "@/features/research/lib/api"

export function useStartResearch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateResearchDto
      idempotencyKey: string
    }) => startResearch(input, idempotencyKey),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: researchKeys.all })
    },
  })
}

export function useClarifyResearch(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SubmitClarificationDto) =>
      clarifyResearch(sessionId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
    },
  })
}

export function useCancelResearch(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => cancelResearchSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
    },
  })
}

export function useRegenerateResearch(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => regenerateResearch(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
      await queryClient.invalidateQueries({
        queryKey: researchKeys.report(sessionId),
      })
    },
  })
}

export function useDeleteResearch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) => deleteResearchSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: researchKeys.all })
    },
  })
}

export function useShareResearch(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => shareResearchSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
    },
  })
}

export function useUnshareResearch(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => unshareResearchSession(sessionId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
    },
  })
}

export function useResearchFollowUp(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateResearchMessageDto) =>
      askResearchFollowUp(sessionId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.messages(sessionId),
      })
    },
  })
}

export function useSubmitResearchFeedback(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: SubmitResearchFeedbackDto) =>
      submitResearchFeedback(sessionId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(sessionId),
      })
    },
  })
}
