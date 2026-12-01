import type { Metadata } from "next"

import { ResearchSessionClient } from "@/features/research/components/research-session-client"
import { env } from "@/lib/env"

export const metadata: Metadata = {
  title: "Research Session",
}

export default async function ResearchSessionPage({
  params,
}: {
  readonly params: Promise<{ id: string }>
}) {
  const { id } = await params

  return (
    <div className="relative flex h-full max-h-full min-h-0 flex-1 flex-col overflow-hidden">
      <ResearchSessionClient
        sessionId={id}
        siteUrl={env.NEXT_PUBLIC_SITE_URL}
      />
    </div>
  )
}
