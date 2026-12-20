import { useCallback, useEffect, useRef, useState } from "react"
import type {
  CancelResearchActionDto,
  ConfirmResearchActionDto,
  CreateResearchDto,
  CreateResearchMessageDto,
  SubmitClarificationDto,
  SubmitResearchFeedbackDto,
  UpdateResearchDto,
} from "@buywise/dtos/research"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "@workspace/ui/components/sonner"

import { researchKeys } from "@/features/research/hooks/queries"
import {
  cancelResearchSession,
  clarifyResearch,
  confirmResearchAction,
  cancelResearchAction,
  deleteResearchSession,
  listResearchMessages,
  regenerateResearch,
  renameResearchSession,
  shareResearchSession,
  startResearch,
  streamResearchFollowUp,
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

export function useDelayedResearchToast(
  isPending: boolean,
  message = "Starting research… Progress will appear shortly."
) {
  useEffect(() => {
    if (!isPending) {
      toast.dismiss("research-delay")
      return
    }
    const timer = window.setTimeout(() => {
      toast.loading(message, {
        id: "research-delay",
        duration: Infinity,
      })
    }, 2000)
    return () => {
      window.clearTimeout(timer)
      toast.dismiss("research-delay")
    }
  }, [isPending, message])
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

export function useRenameResearch() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      sessionId,
      input,
    }: {
      readonly sessionId: string
      readonly input: UpdateResearchDto
    }) => renameResearchSession(sessionId, input),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: researchKeys.all })
      await queryClient.invalidateQueries({
        queryKey: researchKeys.session(variables.sessionId),
      })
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

export function useResearchFollowUpStream(sessionId: string) {
  const queryClient = useQueryClient()
  const abortRef = useRef<AbortController | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [pendingUserContent, setPendingUserContent] = useState<string | null>(
    null
  )
  const [streamingContent, setStreamingContent] = useState("")
  const [streamingStatus, setStreamingStatus] = useState<string | null>(null)
  const [streamError, setStreamError] = useState<Error | null>(null)

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const abort = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
  }, [])

  const mutate = useCallback(
    async (input: CreateResearchMessageDto) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setIsPending(true)
      setPendingUserContent(input.content)
      setStreamingContent("")
      setStreamingStatus("Checking verified session evidence...")
      setStreamError(null)

      try {
        const result = await streamResearchFollowUp(sessionId, input, {
          signal: controller.signal,
          onStatus: (stage) => {
            setStreamingStatus(stage)
          },
          onDelta: (delta) => {
            setStreamingStatus(null)
            setStreamingContent((prev) => prev + delta)
          },
        })
        queryClient.setQueriesData<
          Awaited<ReturnType<typeof listResearchMessages>>
        >({ queryKey: ["research", "messages", sessionId] }, (existing) => {
          if (!existing) {
            return {
              items: [result.userMessage, result.assistantMessage],
              nextCursor: null,
            }
          }
          const seen = new Set(existing.items.map((m) => m.id))
          const appended = [result.userMessage, result.assistantMessage].filter(
            (m) => !seen.has(m.id)
          )
          return {
            ...existing,
            items: [...existing.items, ...appended],
          }
        })
      } catch (err) {
        if (controller.signal.aborted) {
          return
        }
        setStreamError(
          err instanceof Error ? err : new Error("Failed to stream follow-up")
        )
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setPendingUserContent(null)
        setStreamingContent("")
        setStreamingStatus(null)
        setIsPending(false)
      }
    },
    [queryClient, sessionId]
  )

  return {
    mutate,
    abort,
    isPending,
    pendingUserContent,
    streamingContent,
    streamingStatus,
    error: streamError,
  }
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

export function useConfirmResearchAction(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: ConfirmResearchActionDto
      idempotencyKey: string
    }) => confirmResearchAction(sessionId, input, idempotencyKey),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: researchKeys.messages(sessionId),
        }),
        queryClient.invalidateQueries({
          queryKey: ["me"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["alerts"],
        }),
      ])
    },
  })
}

export function useCancelResearchAction(sessionId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CancelResearchActionDto) =>
      cancelResearchAction(sessionId, input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: researchKeys.messages(sessionId),
      })
    },
  })
}
