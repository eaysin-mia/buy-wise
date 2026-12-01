"use client"

import { Skeleton } from "@workspace/ui/components/skeleton"

import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { ReportView } from "@/features/research/components/report-view"
import { ResearchChat } from "@/features/research/components/research-chat"
import { ResearchProgress } from "@/features/research/components/research-progress"
import {
  useCancelResearch,
  useClarifyResearch,
  useRegenerateResearch,
  useResearchFollowUp,
  useShareResearch,
  useUnshareResearch,
} from "@/features/research/hooks/mutations"
import {
  useResearchMessages,
  useResearchReport,
  useResearchSession,
} from "@/features/research/hooks/queries"

export interface ResearchSessionClientProps {
  readonly sessionId: string
  readonly siteUrl: string
}

export function ResearchSessionClient({
  sessionId,
  siteUrl,
}: ResearchSessionClientProps) {
  const sessionQuery = useResearchSession(sessionId)
  const session = sessionQuery.data

  const canLoadReport =
    session?.status === "COMPLETED" || session?.status === "PARTIAL"

  const reportQuery = useResearchReport(sessionId, canLoadReport)
  const messagesQuery = useResearchMessages(
    sessionId,
    { limit: 50 },
    canLoadReport
  )

  const clarifyMutation = useClarifyResearch(sessionId)
  const cancelMutation = useCancelResearch(sessionId)
  const regenerateMutation = useRegenerateResearch(sessionId)
  const shareMutation = useShareResearch(sessionId)
  const unshareMutation = useUnshareResearch(sessionId)
  const followUpMutation = useResearchFollowUp(sessionId)

  if (sessionQuery.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (sessionQuery.error || !session) {
    return (
      <ErrorState
        error={sessionQuery.error}
        onRetry={() => void sessionQuery.refetch()}
      />
    )
  }

  const shareUrl =
    session.isShared && session.shareToken
      ? `${siteUrl}${APP_ROUTES.RESEARCH_SHARE(session.shareToken)}`
      : undefined

  return (
    <div className="flex flex-col gap-6">
      <ResearchProgress
        session={session}
        isCancelling={cancelMutation.isPending}
        onCancel={() => cancelMutation.mutate()}
        isClarifying={clarifyMutation.isPending}
        onClarify={(payload) => clarifyMutation.mutate(payload)}
      />

      {session.failure ? (
        <ErrorState
          title="Research failed"
          description={session.failure.message}
        />
      ) : null}

      {canLoadReport ? (
        reportQuery.isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : reportQuery.error ? (
          <ErrorState
            error={reportQuery.error}
            onRetry={() => void reportQuery.refetch()}
          />
        ) : reportQuery.data ? (
          <>
            <ReportView
              report={reportQuery.data}
              isShared={session.isShared}
              shareUrl={shareUrl}
              isSharing={shareMutation.isPending || unshareMutation.isPending}
              isRegenerating={regenerateMutation.isPending}
              onShare={() => shareMutation.mutate()}
              onUnshare={() => unshareMutation.mutate()}
              onRegenerate={() => regenerateMutation.mutate()}
            />

            <ResearchChat
              messages={messagesQuery.data?.items ?? []}
              sources={reportQuery.data.sources}
              isLoading={messagesQuery.isLoading}
              isSending={followUpMutation.isPending}
              error={followUpMutation.error ?? messagesQuery.error}
              onSendQuestion={async (payload) => {
                await followUpMutation.mutateAsync(payload)
              }}
            />
          </>
        ) : null
      ) : null}
    </div>
  )
}
