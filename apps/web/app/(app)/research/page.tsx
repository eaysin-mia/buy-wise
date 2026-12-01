import type { Metadata } from "next"

import { MESSAGES } from "@/constants/messages"
import { ResearchHistoryClient } from "@/features/research/components/research-history-client"

export const metadata: Metadata = {
  title: MESSAGES.research.historyTitle,
}

export default function ResearchHistoryPage() {
  return (
    <main className="container flex flex-1 flex-col gap-6 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">
        {MESSAGES.research.historyTitle}
      </h1>
      <ResearchHistoryClient />
    </main>
  )
}
