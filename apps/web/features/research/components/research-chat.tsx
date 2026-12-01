"use client"

import type {
  ReportSourceCitationDto,
  ResearchMessageDto,
} from "@buywise/dtos/research"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Marker } from "@workspace/ui/components/marker"
import { Message, MessageContent } from "@workspace/ui/components/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { EmptyState, ErrorState } from "@/components/state-feedback"
import { MESSAGES } from "@/constants/messages"
import { ClaimKindBadge } from "@/features/evidence/components/claim-kind-badge"
import {
  EvidenceChip,
  fromReportSourceDto,
} from "@/features/evidence/components/evidence-chip"
import { ResearchComposer } from "@/features/research/components/research-composer"

export interface ResearchChatProps {
  readonly messages: readonly ResearchMessageDto[]
  readonly sources?: readonly ReportSourceCitationDto[]
  readonly isLoading?: boolean
  readonly isSending?: boolean
  readonly error?: unknown
  readonly onSendQuestion: (payload: {
    readonly content: string
    readonly productIds: string[]
    readonly variantIds: string[]
  }) => void | Promise<void>
}

export function ResearchChat({
  messages,
  sources = [],
  isLoading = false,
  isSending = false,
  error,
  onSendQuestion,
}: ResearchChatProps) {
  const evidenceById = new Map(
    sources.map(fromReportSourceDto).map((s) => [s.id, s])
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Follow-up Q&amp;A</CardTitle>
        <CardDescription>
          Answers are grounded strictly in verified session evidence.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? <ErrorState error={error} /> : null}

        {isLoading ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-2/3 self-end" />
            <Skeleton className="h-20 w-3/4" />
          </div>
        ) : messages.length === 0 ? (
          <EmptyState
            title="No follow-up questions yet"
            description={MESSAGES.research.chatEmpty}
          />
        ) : (
          <MessageScrollerProvider>
            <MessageScroller className="max-h-96 rounded-lg border p-3">
              <MessageScrollerViewport>
                <MessageScrollerContent>
                  <Marker>Session Evidence Q&amp;A</Marker>
                  {messages.map((msg) => {
                    const isUser = msg.role === "USER"
                    return (
                      <Message key={msg.id} align={isUser ? "end" : "start"}>
                        <MessageContent>
                          <Bubble
                            variant={isUser ? "default" : "secondary"}
                            align={isUser ? "end" : "start"}
                          >
                            <BubbleContent>
                              <p className="whitespace-pre-line">
                                {msg.content}
                              </p>
                            </BubbleContent>
                          </Bubble>
                          {!isUser ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <ClaimKindBadge kind="AI_DERIVED" />
                              {msg.evidenceIds.map((evId) => {
                                const ev = evidenceById.get(evId)
                                return ev ? (
                                  <EvidenceChip key={evId} item={ev} />
                                ) : null
                              })}
                            </div>
                          ) : null}
                        </MessageContent>
                      </Message>
                    )
                  })}
                  {isSending ? <Skeleton className="h-14 w-2/3" /> : null}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        )}

        <ResearchComposer
          placeholder={MESSAGES.research.chatPlaceholder}
          isPending={isSending}
          onSubmit={async (payload) => {
            await onSendQuestion({
              content: payload.rawInput,
              productIds: payload.productIds,
              variantIds: payload.variantIds,
            })
          }}
        />
      </CardContent>
    </Card>
  )
}
