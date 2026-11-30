import { useMutation } from "@tanstack/react-query"
import type { CreateResearchDto } from "@buywise/dtos/research"

import { askResearchFollowUp, startResearch } from "@/features/research/lib/api"

export function useStartResearch() {
  return useMutation({
    mutationFn: ({
      input,
      idempotencyKey,
    }: {
      input: CreateResearchDto
      idempotencyKey: string
    }) => startResearch(input, idempotencyKey),
  })
}

export function useResearchFollowUp(sessionId: string) {
  return useMutation({
    mutationFn: (question: string) => askResearchFollowUp(sessionId, question),
  })
}
