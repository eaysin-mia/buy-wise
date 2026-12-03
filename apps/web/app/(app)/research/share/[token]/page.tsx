import type { Metadata } from "next"

import { SharedReportClient } from "@/features/research/components/shared-report-client"

export const metadata: Metadata = {
  title: "Shared Research Report",
}

export default async function SharedResearchReportPage({
  params,
}: {
  readonly params: Promise<{ token: string }>
}) {
  const { token } = await params

  return (
    <main className="container flex flex-1 flex-col gap-6 py-8">
      <SharedReportClient token={token} />
    </main>
  )
}
