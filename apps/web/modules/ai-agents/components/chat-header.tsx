"use client"

import * as React from "react"

import { AppHeader } from "@/app/(app)/_components/app-header"
import { ContextUsage } from "@/modules/ai-agents/components/context-usage"
import { NewChatButton } from "@/modules/ai-agents/components/new-chat-button"
import { ThreadSwitcher } from "@/modules/ai-agents/components/thread-switcher"
import type { ChatThread } from "@/modules/ai-agents/dtos/thread.dto"

export function ChatHeader({
  threads = [],
  activeThreadId = null,
  onSelectThread,
  onNewThread,
  onRenameThread,
  onDeleteThread,
  isBusy,
  totalTokens,
  contextLimit,
  modelName,
  className,
  ...props
}: React.ComponentProps<"header"> & {
  threads?: ChatThread[]
  activeThreadId?: string | null
  onSelectThread?: (thread: ChatThread) => void
  onNewThread?: () => void
  onRenameThread?: (threadId: string, newTitle: string) => void
  onDeleteThread?: (threadId: string) => void
  isBusy?: boolean
  totalTokens?: number
  contextLimit?: number
  modelName?: string
}) {
  const titleSlot =
    onSelectThread && onNewThread && onRenameThread && onDeleteThread ? (
      <ThreadSwitcher
        threads={threads}
        activeThreadId={activeThreadId}
        onSelectThread={onSelectThread}
        onNewThread={onNewThread}
        onRenameThread={onRenameThread}
        onDeleteThread={onDeleteThread}
      />
    ) : (
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-semibold text-foreground">New chat</span>
        <span className="hidden text-xs text-muted-foreground sm:inline">
          Ask the agent to change your code.
        </span>
      </div>
    )

  const actionsSlot = (
    <>
      <div className="hidden sm:flex">
        <ContextUsage
          totalTokens={totalTokens}
          contextLimit={contextLimit}
          modelName={modelName}
        />
      </div>
      {onNewThread && <NewChatButton onClick={onNewThread} />}
    </>
  )

  return (
    <AppHeader
      title={titleSlot}
      actions={actionsSlot}
      className={className}
      {...props}
    />
  )
}
