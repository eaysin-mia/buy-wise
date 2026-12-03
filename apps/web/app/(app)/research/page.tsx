import type { Metadata } from "next"

import { MESSAGES } from "@/constants/messages"
import { ResearchHistoryClient } from "@/features/research/components/research-history-client"

export const metadata: Metadata = {
  title: MESSAGES.research.historyTitle,
}

export default function ResearchHistoryPage() {
  return (
    <div className="relative flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden">
      <ResearchHistoryClient />
    </div>
  )
}
