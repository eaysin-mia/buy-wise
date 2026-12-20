"use client"

import Link from "next/link"
import type { ResearchMode } from "@buywise/dtos/research"
import { useSession } from "@workspace/ui/components/auth"
import { useRouter } from "next/navigation"
import { Badge } from "@workspace/ui/components/badge"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Button } from "@workspace/ui/components/button"
import { Message, MessageContent } from "@workspace/ui/components/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"
import { PlusIcon, Share2Icon, SquareIcon, Trash2Icon } from "lucide-react"

import { AppHeader } from "@/components/layout/app-header"
import { ErrorState } from "@/components/state-feedback"
import { APP_ROUTES } from "@/constants/app-routes"
import { MESSAGES } from "@/constants/messages"
import { GuestUpgradePrompt } from "@/features/research/components/guest-upgrade-prompt"
import { MessageActions } from "@/features/research/components/message-actions"
import { ReportView } from "@/features/research/components/report-view"
import { ResearchChat } from "@/features/research/components/research-chat"
import {
  detectQueryInputType,
  formatFollowUpWithFocus,
  ResearchComposer,
} from "@/features/research/components/research-composer"
import {
  ResearchClarificationCard,
  ResearchProgress,
} from "@/features/research/components/research-progress"
import {
  useCancelResearch,
  useCancelResearchAction,
  useClarifyResearch,
  useConfirmResearchAction,
  useDelayedResearchToast,
  useRegenerateResearch,
  useResearchFollowUpStream,
  useShareResearch,
  useStartResearch,
  useSubmitResearchFeedback,
  useUnshareResearch,
} from "@/features/research/hooks/mutations"
import {
  useResearchMessages,
  useResearchReport,
  useResearchSession,
} from "@/features/research/hooks/queries"
import {
  createResearchIdempotencyKey,
  savePendingResearchDraft,
} from "@/features/research/utils/research.utils"
import { ApiError } from "@/lib/api-errors"
import { authClient } from "@/lib/auth-client"

export interface ResearchSessionClientProps {
  readonly sessionId: string
  readonly siteUrl: string
}

export function ResearchSessionClient({
  sessionId,
  siteUrl,
}: ResearchSessionClientProps) {
  const router = useRouter()
  const { data: clientSession } = useSession(authClient)
  const sessionQuery = useResearchSession(sessionId)
  const session = sessionQuery.data

  const canLoadReport =
    session?.status === "COMPLETED" || session?.status === "PARTIAL"
  const isActive = session?.status === "QUEUED" || session?.status === "RUNNING"
  const needsClarification =
    session?.status === "NEEDS_CLARIFICATION" &&
    Boolean(session.clarifications && session.clarifications.length > 0)

  const reportQuery = useResearchReport(sessionId, canLoadReport)
  const isMetaOrOutOfScope = Boolean(
    reportQuery.data?.notices.some(
      (n) => n.code === "META_HELP" || n.code === "OUT_OF_SCOPE"
    )
  )
  const messagesQuery = useResearchMessages(
    sessionId,
    { limit: 50 },
    canLoadReport && !isMetaOrOutOfScope
  )

  const clarifyMutation = useClarifyResearch(sessionId)
  const cancelMutation = useCancelResearch(sessionId)
  const regenerateMutation = useRegenerateResearch(sessionId)
  const shareMutation = useShareResearch(sessionId)
  const unshareMutation = useUnshareResearch(sessionId)
  const startMutation = useStartResearch()
  const followUpMutation = useResearchFollowUpStream(sessionId)
  const feedbackMutation = useSubmitResearchFeedback(sessionId)
  const confirmActionMutation = useConfirmResearchAction(sessionId)
  const cancelActionMutation = useCancelResearchAction(sessionId)
  useDelayedResearchToast(
    sessionQuery.isLoading || startMutation.isPending,
    "Loading research… Progress will appear when it is ready."
  )

  const isGuestFollowUpBlocked =
    Boolean(clientSession?.user.isAnonymous) &&
    canLoadReport &&
    !isMetaOrOutOfScope

  const startNewResearchFromSession = async (payload: {
    readonly rawInput: string
    readonly mode?: ResearchMode
    readonly productIds?: string[]
    readonly variantIds?: string[]
  }) => {
    const inputType = detectQueryInputType(payload.rawInput)
    const isCompareQuery = /\b(vs\.?|versus|compare)\b/i.test(payload.rawInput)
    try {
      const created = await startMutation.mutateAsync({
        input: {
          rawInput: payload.rawInput,
          inputType,
          mode:
            payload.mode ??
            (isCompareQuery
              ? "COMPARE"
              : inputType === "NATURAL_LANGUAGE"
                ? "REQUIREMENTS"
                : "PRODUCT"),
          country: "BD",
          currency: "BDT",
          productIds: payload.productIds ?? [],
          variantIds: payload.variantIds ?? [],
        },
        idempotencyKey: createResearchIdempotencyKey(),
      })
      router.push(APP_ROUTES.RESEARCH_SESSION(created.id))
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.statusCode === 429 &&
        clientSession?.user.isAnonymous
      ) {
        savePendingResearchDraft({ rawInput: payload.rawInput })
      }
      throw err
    }
  }

  if (sessionQuery.isLoading) {
    return (
      <div className="relative mx-auto flex size-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <AppHeader title="Loading research..." backHref={APP_ROUTES.RESEARCH} />
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-4 py-6">
          <Skeleton className="h-12 w-2/3 self-end rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (sessionQuery.error || !session) {
    return (
      <div className="relative mx-auto flex size-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
        <AppHeader title="Research Session" backHref={APP_ROUTES.RESEARCH} />
        <div className="mx-auto w-full max-w-2xl px-4 py-6">
          <ErrorState
            error={sessionQuery.error}
            onRetry={() => void sessionQuery.refetch()}
          />
        </div>
      </div>
    )
  }

  const shareUrl =
    session.isShared && session.shareToken
      ? `${siteUrl}${APP_ROUTES.RESEARCH_SHARE(session.shareToken)}`
      : undefined

  const reportCopyText = reportQuery.data
    ? [
        `Verdict: ${reportQuery.data.verdict}`,
        ...reportQuery.data.blocks.flatMap((b) =>
          "body" in b && b.body
            ? [`${b.title ?? b.type.toUpperCase()}\n${b.body}`]
            : []
        ),
      ].join("\n\n")
    : ""

  return (
    <div className="relative mx-auto flex size-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <AppHeader
        title={session.title ?? session.rawInput}
        badge={<Badge variant="outline">{session.status}</Badge>}
        actions={
          <div className="flex items-center gap-1.5">
            {isActive ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                {cancelMutation.isPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <SquareIcon
                    data-icon="inline-start"
                    className="fill-current"
                    aria-hidden="true"
                  />
                )}
                <span className="hidden sm:inline">
                  {MESSAGES.common.cancel}
                </span>
              </Button>
            ) : null}

            {canLoadReport ? (
              session.isShared ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={unshareMutation.isPending}
                  onClick={() => unshareMutation.mutate()}
                >
                  <Trash2Icon data-icon="inline-start" aria-hidden="true" />
                  <span className="hidden sm:inline">
                    {MESSAGES.common.unshare}
                  </span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={shareMutation.isPending}
                  onClick={() => shareMutation.mutate()}
                >
                  {shareMutation.isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Share2Icon data-icon="inline-start" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {MESSAGES.common.share}
                  </span>
                </Button>
              )
            ) : null}

            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link href={APP_ROUTES.RESEARCH} />}
            >
              <PlusIcon data-icon="inline-start" aria-hidden="true" />
              <span className="hidden sm:inline">New</span>
            </Button>
          </div>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col">
        <MessageScrollerProvider autoScroll scrollMargin={72}>
          <MessageScroller className="size-full">
            <MessageScrollerViewport>
              <MessageScrollerContent className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-3 py-4 sm:px-6 sm:py-6">
                <MessageScrollerItem
                  messageId={`${session.id}-query`}
                  scrollAnchor={true}
                  className="scroll-mt-6"
                >
                  <Message align="end">
                    <MessageContent className="items-end gap-2">
                      <Bubble align="end" variant="muted">
                        <BubbleContent>
                          <p className="whitespace-pre-line">
                            {session.rawInput}
                          </p>
                        </BubbleContent>
                      </Bubble>
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>

                <MessageScrollerItem
                  messageId={`${session.id}-research`}
                  scrollAnchor={false}
                  className="scroll-mt-6"
                >
                  <Message align="start">
                    <MessageContent className="gap-4">
                      <ResearchProgress
                        session={session}
                        isCancelling={cancelMutation.isPending}
                        onCancel={() => cancelMutation.mutate()}
                      />

                      {session.failure ? (
                        <ErrorState
                          title={
                            session.failure.code === "AI_FAILED"
                              ? MESSAGES.research.aiCapacityTitle
                              : "Research failed"
                          }
                          description={session.failure.message}
                          isRetrying={regenerateMutation.isPending}
                          onRetry={() => regenerateMutation.mutate()}
                        />
                      ) : null}

                      {canLoadReport ? (
                        reportQuery.isLoading ? (
                          <div className="flex flex-col gap-3">
                            <Skeleton className="h-24 w-full rounded-xl" />
                            <Skeleton className="h-44 w-full rounded-xl" />
                          </div>
                        ) : reportQuery.error ? (
                          <ErrorState
                            error={reportQuery.error}
                            onRetry={() => void reportQuery.refetch()}
                          />
                        ) : reportQuery.data ? (
                          <>
                            <ReportView
                              report={reportQuery.data}
                              mode={session.mode}
                              isShared={session.isShared}
                              shareUrl={shareUrl}
                              feedback={session.feedback}
                              isSubmittingFeedback={feedbackMutation.isPending}
                              onFeedback={(productId, action) => {
                                feedbackMutation.mutate({ productId, action })
                              }}
                              onStartNewResearch={(prompt) => {
                                void startNewResearchFromSession({
                                  rawInput: prompt,
                                }).catch(() => undefined)
                              }}
                              onFollowUp={(question) => {
                                void followUpMutation.mutate({
                                  content: question,
                                })
                              }}
                              isFollowingUp={
                                followUpMutation.isPending ||
                                startMutation.isPending
                              }
                            />
                            <MessageActions
                              text={reportCopyText}
                              onRetry={() => regenerateMutation.mutate()}
                            />
                          </>
                        ) : null
                      ) : null}
                    </MessageContent>
                  </Message>
                </MessageScrollerItem>

                {canLoadReport && !isMetaOrOutOfScope ? (
                  <ResearchChat
                    sessionId={sessionId}
                    messages={messagesQuery.data?.items ?? []}
                    sources={reportQuery.data?.sources ?? []}
                    isAnonymous={Boolean(clientSession?.user.isAnonymous)}
                    isLoading={messagesQuery.isLoading}
                    isSending={followUpMutation.isPending}
                    isConfirmingAction={confirmActionMutation.isPending}
                    isCancellingAction={cancelActionMutation.isPending}
                    actionError={
                      confirmActionMutation.error ?? cancelActionMutation.error
                    }
                    pendingUserContent={followUpMutation.pendingUserContent}
                    streamingContent={followUpMutation.streamingContent}
                    streamingStatus={followUpMutation.streamingStatus}
                    streamError={followUpMutation.error}
                    error={messagesQuery.error}
                    onSubmitFollowUp={(content) => {
                      void followUpMutation.mutate({ content })
                    }}
                    onConfirmAction={(payload) => {
                      confirmActionMutation.mutate({
                        input: payload,
                        idempotencyKey: createResearchIdempotencyKey(),
                      })
                    }}
                    onCancelAction={(payload) => {
                      cancelActionMutation.mutate(payload)
                    }}
                  />
                ) : null}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <MessageScrollerButton className="right-4 bottom-4" />
          </MessageScroller>
        </MessageScrollerProvider>
      </div>

      {needsClarification || canLoadReport || isActive ? (
        <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
          <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
            {startMutation.error instanceof ApiError &&
            startMutation.error.statusCode === 429 &&
            clientSession?.user.isAnonymous ? (
              <GuestUpgradePrompt
                redirectTo={APP_ROUTES.RESEARCH_SESSION(sessionId)}
              />
            ) : startMutation.error ? (
              <ErrorState error={startMutation.error} />
            ) : null}
            {needsClarification ? (
              <ResearchClarificationCard
                session={session}
                isClarifying={clarifyMutation.isPending}
                onClarify={(payload) => clarifyMutation.mutate(payload)}
              />
            ) : isGuestFollowUpBlocked ? (
              <GuestUpgradePrompt
                redirectTo={APP_ROUTES.RESEARCH_SESSION(sessionId)}
              />
            ) : (
              <ResearchComposer
                context={isMetaOrOutOfScope ? "new-research" : "follow-up"}
                placeholder={
                  isActive
                    ? "Researching verified sources..."
                    : isMetaOrOutOfScope
                      ? MESSAGES.research.composerPlaceholder
                      : MESSAGES.research.chatPlaceholder
                }
                isPending={
                  followUpMutation.isPending ||
                  startMutation.isPending ||
                  isActive
                }
                isActive={isActive || followUpMutation.isPending}
                onCancel={
                  isActive
                    ? () => cancelMutation.mutate()
                    : followUpMutation.isPending
                      ? () => followUpMutation.abort()
                      : undefined
                }
                onSubmit={async ({
                  rawInput,
                  mode,
                  actionFocus,
                  productIds,
                  variantIds,
                }) => {
                  if (!canLoadReport) {
                    return
                  }
                  if (isMetaOrOutOfScope) {
                    await startNewResearchFromSession({
                      rawInput,
                      mode,
                      productIds,
                      variantIds,
                    })
                    return
                  }
                  await followUpMutation.mutate({
                    content: formatFollowUpWithFocus(rawInput, actionFocus),
                    productIds,
                    variantIds,
                  })
                }}
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
