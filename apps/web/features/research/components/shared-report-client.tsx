"use client"

import { Skeleton } from "@workspace/ui/components/skeleton"

import { ErrorState } from "@/components/state-feedback"
import { ReportView } from "@/features/research/components/report-view"
import { useSharedResearchReport } from "@/features/research/hooks/queries"

export interface SharedReportClientProps {
  readonly token: string
}

export function SharedReportClient({ token }: SharedReportClientProps) {
  const reportQuery = useSharedResearchReport(token)

  if (reportQuery.isLoading) {
    return <Skeleton className="h-64 w-full" />
  }

  if (reportQuery.error || !reportQuery.data) {
    return (
      <ErrorState
        title="Shared report unavailable"
        error={reportQuery.error}
        onRetry={() => void reportQuery.refetch()}
      />
    )
  }

  return <ReportView report={reportQuery.data} />
}
