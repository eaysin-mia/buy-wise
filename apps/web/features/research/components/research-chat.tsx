"use client"

import type {
  CancelResearchActionDto,
  ConfirmResearchActionDto,
  ReportSourceCitationDto,
  ResearchMessageDto,
} from "@buywise/dtos/research"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Marker } from "@workspace/ui/components/marker"
import { Message, MessageContent } from "@workspace/ui/components/message"
import { MessageScrollerItem } from "@workspace/ui/components/message-scroller"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Spinner } from "@workspace/ui/components/spinner"

import { ErrorState } from "@/components/state-feedback"
import {
  EvidenceChip,
  fromReportSourceDto,
} from "@/features/evidence/components/evidence-chip"
import { MarkdownContent } from "@/features/research/components/markdown-content"
import { MessageActions } from "@/features/research/components/message-actions"
import { ResearchActionCard } from "@/features/research/components/research-action-card"

export interface ResearchChatProps {
  readonly sessionId?: string
  readonly messages: readonly ResearchMessageDto[]
  readonly sources?: readonly ReportSourceCitationDto[]
  readonly isAnonymous?: boolean
  readonly isLoading?: boolean
  readonly isSending?: boolean
  readonly isConfirmingAction?: boolean
  readonly isCancellingAction?: boolean
  readonly actionError?: unknown
  readonly pendingUserContent?: string | null
  readonly streamingContent?: string
  readonly streamingStatus?: string | null
  readonly streamError?: Error | null
  readonly error?: unknown
  readonly onSubmitFollowUp?: (content: string) => void
  readonly onConfirmAction?: (payload: ConfirmResearchActionDto) => void
  readonly onCancelAction?: (payload: CancelResearchActionDto) => void
}

export function ResearchChat({
  sessionId = "",
  messages,
  sources = [],
  isAnonymous = false,
  isLoading = false,
  isSending = false,
  isConfirmingAction = false,
  isCancellingAction = false,
  actionError,
  pendingUserContent = null,
  streamingContent = "",
  streamingStatus = null,
  streamError = null,
  error,
  onSubmitFollowUp,
  onConfirmAction,
  onCancelAction,
}: ResearchChatProps) {
  const evidenceById = new Map(
    sources.map(fromReportSourceDto).map((s) => [s.id, s])
  )

  if (error) {
    return <ErrorState error={error} />
  }

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-10 w-2/3 self-end rounded-2xl" />
        <Skeleton className="h-24 w-5/6 rounded-2xl" />
      </div>
    )
  }

  if (
    messages.length === 0 &&
    !isSending &&
    !pendingUserContent &&
    !streamError
  ) {
    return null
  }

  return (
    <div className="flex flex-col gap-6">
      <Marker>Follow-up Q&amp;A</Marker>
      {messages.map((msg, index) => {
        const isUser = msg.role === "USER"
        const isSuperseded = index < messages.length - 1 || isSending
        return (
          <MessageScrollerItem
            key={msg.id}
            messageId={msg.id}
            scrollAnchor={isUser}
          >
            {isUser ? (
              <Message align="end">
                <MessageContent className="items-end gap-2">
                  <Bubble variant="muted" align="end">
                    <BubbleContent>
                      <p className="whitespace-pre-line">{msg.content}</p>
                    </BubbleContent>
                  </Bubble>
                </MessageContent>
              </Message>
            ) : (
              <Message align="start">
                <MessageContent className="gap-3">
                  <MarkdownContent content={msg.content} />
                  {msg.actionProposal ? (
                    <ResearchActionCard
                      sessionId={sessionId}
                      messageId={msg.id}
                      proposal={msg.actionProposal}
                      isAnonymous={isAnonymous}
                      isSuperseded={isSuperseded}
                      isSubmittingFollowUp={isSending}
                      isConfirming={isConfirmingAction}
                      isCancelling={isCancellingAction}
                      confirmError={actionError}
                      onSubmitFollowUp={onSubmitFollowUp}
                      onConfirm={onConfirmAction}
                      onCancel={onCancelAction}
                    />
                  ) : null}
                  {msg.evidenceIds.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.evidenceIds.map((evId) => {
                        const ev = evidenceById.get(evId)
                        return ev ? <EvidenceChip key={evId} item={ev} /> : null
                      })}
                    </div>
                  ) : null}
                  <MessageActions text={msg.content} />
                </MessageContent>
              </Message>
            )}
          </MessageScrollerItem>
        )
      })}
      {pendingUserContent ? (
        <Message align="end">
          <MessageContent className="items-end gap-2">
            <Bubble variant="muted" align="end">
              <BubbleContent>
                <p className="whitespace-pre-line">{pendingUserContent}</p>
              </BubbleContent>
            </Bubble>
          </MessageContent>
        </Message>
      ) : null}
      {isSending ? (
        <Message align="start">
          <MessageContent className="gap-3">
            {streamingContent ? (
              <MarkdownContent content={streamingContent} />
            ) : (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Spinner />
                <span>
                  {streamingStatus ?? "Checking verified session evidence..."}
                </span>
              </div>
            )}
          </MessageContent>
        </Message>
      ) : null}
      {streamError ? <ErrorState error={streamError} /> : null}
    </div>
  )
}
