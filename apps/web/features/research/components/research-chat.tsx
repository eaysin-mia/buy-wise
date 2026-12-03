"use client"

import type {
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

export interface ResearchChatProps {
  readonly messages: readonly ResearchMessageDto[]
  readonly sources?: readonly ReportSourceCitationDto[]
  readonly isLoading?: boolean
  readonly isSending?: boolean
  readonly pendingUserContent?: string | null
  readonly streamingContent?: string
  readonly streamError?: Error | null
  readonly error?: unknown
}

export function ResearchChat({
  messages,
  sources = [],
  isLoading = false,
  isSending = false,
  pendingUserContent = null,
  streamingContent = "",
  streamError = null,
  error,
}: ResearchChatProps) {
  const evidenceById = new Map(
    sources.map(fromReportSourceDto).map((s) => [s.id, s])
  )

  if (error) {
    return <ErrorState error={error} />
  }

  if (isLoading) {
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
      {messages.map((msg) => {
        const isUser = msg.role === "USER"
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
                <span>Checking verified session evidence...</span>
              </div>
            )}
          </MessageContent>
        </Message>
      ) : null}
      {streamError ? <ErrorState error={streamError} /> : null}
    </div>
  )
}
