import type { Metadata } from "next"

import { MESSAGES } from "@/constants/messages"
import { ResearchHistoryClient } from "@/features/research/components/research-history-client"

export const metadata: Metadata = {
  title: MESSAGES.research.historyTitle,
}

export default async function ResearchHistoryPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ q?: string | string[] }>
}) {
  const params = await searchParams
  const rawQ = Array.isArray(params.q) ? params.q[0] : params.q
  const initialQuery = typeof rawQ === "string" ? rawQ.trim() : ""

  return (
    <div className="relative flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden">
      <ResearchHistoryClient initialQuery={initialQuery} />
    </div>
  )
}
