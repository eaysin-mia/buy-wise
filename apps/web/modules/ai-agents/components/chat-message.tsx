"use client"

import * as React from "react"

import {
  type ChatMessagePart,
  type ChatUIMessage,
  type TextMessagePart,
} from "@/modules/ai-agents/dtos/thread.dto"
import { ImagePreviewDialog } from "@/modules/ai-agents/components/image-preview-dialog"
import { MessageActions } from "@/modules/ai-agents/components/message-actions"
import { AskUserPart } from "@/modules/ai-agents/components/parts/ask-user-part"
import { GithubRepoPart } from "@/modules/ai-agents/components/parts/github-repo-part"
import { ReasoningPart } from "@/modules/ai-agents/components/parts/reasoning-part"
import { SourcesPart } from "@/modules/ai-agents/components/parts/sources-part"
import { TextPart } from "@/modules/ai-agents/components/parts/text-part"
import { WebSearchPart } from "@/modules/ai-agents/components/parts/web-search-part"
import {
  Attachment,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import { Message, MessageContent } from "@workspace/ui/components/message"
import {
  Trace,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"
import { StatusIcon } from "@/modules/ai-agents/components/status-icon"
import { FileIcon } from "lucide-react"

type StepPart = Extract<
  ChatMessagePart,
  {
    type: "reasoning" | "tool-github_repo" | "tool-ask_user" | "tool-web_search"
  }
>

export function ChatMessage({
  message,
  isStreaming = false,
  onRetry,
}: {
  message: ChatUIMessage
  isStreaming?: boolean
  onRetry?: () => void
}) {
  if (message.role === "user") {
    const fileParts = message.parts.filter(
      (part): part is Extract<typeof part, { type: "file" }> =>
        part.type === "file"
    )
    const text = message.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("")

    return (
      <Message align="end">
        <MessageContent className="items-end gap-2">
          {fileParts.length > 0 && (
            <AttachmentGroup className="flex-wrap justify-end gap-2">
              {fileParts.map((file, idx) => {
                const isImage = file.mediaType?.startsWith("image/")
                const chip = (
                  <Attachment size="sm" state="done">
                    {isImage ? (
                      <AttachmentMedia variant="image">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={file.url}
                          alt={file.filename || "Attached image"}
                          className="size-full object-cover"
                        />
                      </AttachmentMedia>
                    ) : (
                      <AttachmentMedia variant="icon">
                        <FileIcon />
                      </AttachmentMedia>
                    )}
                    <AttachmentContent>
                      <AttachmentTitle className="max-w-32 truncate">
                        {file.filename || (isImage ? "Image" : "File")}
                      </AttachmentTitle>
                    </AttachmentContent>
                  </Attachment>
                )

                return isImage ? (
                  <ImagePreviewDialog
                    key={idx}
                    src={file.url}
                    filename={file.filename}
                    alt={file.filename || "Attached image"}
                  >
                    {chip}
                  </ImagePreviewDialog>
                ) : (
                  <React.Fragment key={idx}>{chip}</React.Fragment>
                )
              })}
            </AttachmentGroup>
          )}
          {text && (
            <Bubble align="end" variant="muted">
              <BubbleContent>{text}</BubbleContent>
            </Bubble>
          )}
        </MessageContent>
      </Message>
    )
  }

  const blocks = groupParts(message.parts)
  const reasoningParts = message.parts.filter(
    (part) => part.type === "reasoning"
  )
  const text = blocks
    .flatMap((block) => (Array.isArray(block) ? [] : block.text))
    .join("\n\n")

  const hasActiveRunningPart = message.parts.some((part) => {
    if (part.type === "reasoning") {
      return part.state === "streaming"
    }
    if (part.type.startsWith("tool-")) {
      // ask_user waits for user input in QuestionCard, not an active background process
      if (part.type === "tool-ask_user") {
        return false
      }
      const toolPart = part as { state?: string }
      return (
        toolPart.state !== "output-available" &&
        toolPart.state !== "output-error"
      )
    }
    if (part.type === "text") {
      return (part as { state?: string }).state === "streaming"
    }
    return false
  })

  if (!isStreaming && !text && blocks.length === 0) {
    return null
  }

  return (
    <Message align="start">
      <MessageContent>
        {blocks.map((block, index) => {
          const isLastBlock = index === blocks.length - 1
          return Array.isArray(block) ? (
            <Trace key={index}>
              {block.map((part, partIndex) => {
                switch (part.type) {
                  case "reasoning":
                    return (
                      <ReasoningPart
                        key={partIndex}
                        part={part}
                        isStreaming={isStreaming}
                        duration={
                          message.metadata?.reasoningDurations?.[
                            reasoningParts.indexOf(part)
                          ]
                        }
                      />
                    )
                  case "tool-github_repo":
                    return (
                      <GithubRepoPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                  case "tool-ask_user":
                    return <AskUserPart key={part.toolCallId} part={part} />
                  case "tool-web_search":
                    return (
                      <WebSearchPart
                        key={part.toolCallId}
                        part={part}
                        isStreaming={isStreaming}
                      />
                    )
                }
              })}
              {isLastBlock && isStreaming && !hasActiveRunningPart && (
                <TraceLine status="running">
                  <TraceIcon>
                    <StatusIcon status="running" />
                  </TraceIcon>
                  <TraceTitle>Thinking</TraceTitle>
                </TraceLine>
              )}
            </Trace>
          ) : (
            <TextPart key={index} part={block} />
          )
        })}
        {isStreaming &&
          !hasActiveRunningPart &&
          !Array.isArray(blocks.at(-1)) && (
            <Trace>
              <TraceLine status="running">
                <TraceIcon>
                  <StatusIcon status="running" />
                </TraceIcon>
                <TraceTitle>Thinking</TraceTitle>
              </TraceLine>
            </Trace>
          )}
        {!isStreaming && <SourcesPart parts={message.parts} />}
        {!isStreaming && text && (
          <MessageActions text={text} onRetry={onRetry} />
        )}
      </MessageContent>
    </Message>
  )
}

// Text splits the steps into runs, and each run of steps gets its own Trace.
function groupParts(parts: ChatMessagePart[]) {
  return mergeTextParts(parts).reduce<(TextMessagePart | StepPart[])[]>(
    (blocks, part) => {
      if (part.type === "text") {
        if (part.text.trim()) {
          blocks.push(part)
        }
        return blocks
      }

      if (!isStepPart(part)) {
        return blocks
      }

      const last = blocks.at(-1)
      if (Array.isArray(last)) {
        last.push(part)
      } else {
        blocks.push([part])
      }
      return blocks
    },
    []
  )
}

function isStepPart(part: ChatMessagePart): part is StepPart {
  // An unanswered question shows in the QuestionCard, not in the Trace.
  if (part.type === "tool-ask_user") {
    return part.state === "output-available"
  }

  return (
    part.type === "reasoning" ||
    part.type === "tool-github_repo" ||
    part.type === "tool-web_search"
  )
}

// Web search replies stream one text part per citation, so join them back
// into one markdown document.
function mergeTextParts(parts: ChatMessagePart[]) {
  return parts
    .filter((part) => part.type !== "source-url")
    .reduce<ChatMessagePart[]>((merged, part) => {
      const last = merged.at(-1)
      if (part.type === "text" && last?.type === "text") {
        merged[merged.length - 1] = { ...part, text: last.text + part.text }
        return merged
      }
      merged.push(part)
      return merged
    }, [])
}
