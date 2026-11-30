import { useMutation } from "@tanstack/react-query"

import {
  askResearchFollowUp,
  type CreateResearchInput,
  startResearch,
} from "@/features/research/lib/api"

export function useStartResearch() {
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateResearchInput
      idempotencyKey: string
    }) => startResearch(input, idempotencyKey),
  })
}

export function useResearchFollowUp(sessionId: string) {
  return useMutation({
    mutationFn: (question: string) => askResearchFollowUp(sessionId, question),
  })
}
