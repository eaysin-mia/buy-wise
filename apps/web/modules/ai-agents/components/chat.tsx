"use client"

import * as React from "react"
import { useChat } from "@ai-sdk/react"
import {
  type FileUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai"

import { useSession } from "@/lib/auth-client"
import {
  type GatewayModel,
  getModelContextLimit,
} from "@/modules/ai-agents/providers/models"
import type {
  ChatThread,
  ChatUIMessage,
} from "@/modules/ai-agents/dtos/thread.dto"
import {
  generateThreadTitle,
  loadThreads,
  saveThreads,
} from "@/modules/ai-agents/utils/threads.storage"
import { calculateConversationTokens } from "@/modules/ai-agents/utils/tokens"
import { ChatHeader } from "@/modules/ai-agents/components/chat-header"
import { ChatMessage } from "@/modules/ai-agents/components/chat-message"
import { Checkpoint } from "@/modules/ai-agents/components/checkpoint"
import {
  PromptForm,
  type PromptCommand,
} from "@/modules/ai-agents/components/prompt-form"
import { QuestionCard } from "@/modules/ai-agents/components/question-card"
import { StatusIcon } from "@/modules/ai-agents/components/status-icon"
import { Suggestions } from "@/modules/ai-agents/components/suggestions"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import { Button } from "@workspace/ui/components/button"
import {
  EraserIcon,
  FolderGit2Icon,
  GlobeIcon,
  MessageCircleDashedIcon,
  PaperclipIcon,
  RefreshCcwIcon,
  TelescopeIcon,
} from "lucide-react"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { Message, MessageContent } from "@workspace/ui/components/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import {
  Trace,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"

const CHAT_COMMANDS: PromptCommand[] = [
  {
    id: "search",
    label: "/search",
    description: "Search the web for real-time information",
    group: "Actions",
    icon: GlobeIcon,
    insertText: "Search the web for: ",
  },
  {
    id: "research",
    label: "/research",
    description: "Conduct multi-step deep research",
    group: "Actions",
    icon: TelescopeIcon,
    insertText: "Conduct deep research on: ",
  },
  {
    id: "github",
    label: "/github",
    description: "Inspect a GitHub repository",
    group: "Actions",
    icon: FolderGit2Icon,
    insertText: "Analyze the GitHub repository: ",
  },
  {
    id: "attach",
    label: "/attach",
    description: "Attach photos or files",
    group: "Utilities",
    icon: PaperclipIcon,
    onSelect: (ctx) => ctx.openFilePicker(),
  },
  {
    id: "clear",
    label: "/clear",
    description: "Clear prompt and attachments",
    group: "Utilities",
    icon: EraserIcon,
    onSelect: (ctx) => {
      ctx.setInput("")
      ctx.clearAttachments()
    },
  },
]

const CHAT_MENTIONS: PromptCommand[] = [
  {
    id: "web-search",
    label: "@web-search",
    description: "Reference Web Search tool",
    group: "Tools",
    icon: GlobeIcon,
    insertText: "@web-search ",
  },
  {
    id: "github-repo",
    label: "@github-repo",
    description: "Reference GitHub Repository tool",
    group: "Tools",
    icon: FolderGit2Icon,
    insertText: "@github-repo ",
  },
  {
    id: "deep-research",
    label: "@deep-research",
    description: "Use deep research mode",
    group: "Tools",
    icon: TelescopeIcon,
    insertText: "@deep-research ",
  },
]

const CHAT_CONTEXT_ACTIONS: PromptCommand[] = [
  {
    id: "web-search",
    label: "Web Search",
    icon: GlobeIcon,
    onSelect: ({ setInput }) =>
      setInput((prev) =>
        prev ? `${prev} (Search the web)` : "Search the web for: "
      ),
  },
  {
    id: "deep-research",
    label: "Deep Research",
    icon: TelescopeIcon,
    onSelect: ({ setInput }) =>
      setInput((prev) =>
        prev ? `${prev} (Use deep research)` : "Conduct deep research on: "
      ),
  },
]

export function Chat({ models }: { models: GatewayModel[] }) {
  const { data: session } = useSession()
  const userId = session?.user?.id

  const [model, setModel] = React.useState(models[0]?.id ?? "")
  const [effort, setEffort] = React.useState("medium")
  const [threads, setThreads] = React.useState<ChatThread[]>([])
  const [activeThreadId, setActiveThreadId] = React.useState<string | null>(
    null
  )

  const {
    messages,
    setMessages,
    sendMessage,
    regenerate,
    status,
    stop,
    error,
    clearError,
    addToolOutput,
  } = useChat<ChatUIMessage>({
    // Resume the conversation automatically once the user has answered the
    // ask_user questionnaire.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
  })

  // Load threads on mount and when session user changes
  React.useEffect(() => {
    const loaded = loadThreads(userId)
    setThreads(loaded)

    // Check URL query param for active thread on initial mount
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const threadParam = params.get("thread")
      if (threadParam) {
        const match = loaded.find((t) => t.id === threadParam)
        if (match && match.messages.length > 0) {
          setActiveThreadId(match.id)
          setMessages(match.messages)
          if (match.model && models.some((m) => m.id === match.model)) {
            setModel(match.model)
          }
          if (match.effort) {
            setEffort(match.effort)
          }
        }
      }
    }
  }, [userId, models, setMessages])

  const resolvedModel = models.some((m) => m.id === model)
    ? model
    : (models[0]?.id ?? "")

  const isBusy = status === "submitted" || status === "streaming"

  // Sync messages in memory for active thread while conversation progresses
  React.useEffect(() => {
    if (!activeThreadId || messages.length === 0) return

    setThreads((prev) => {
      const threadIndex = prev.findIndex((t) => t.id === activeThreadId)
      if (threadIndex === -1) return prev

      const currentThread = prev[threadIndex]
      if (!currentThread) return prev

      const updatedThread: ChatThread = {
        ...currentThread,
        messages,
        updatedAt: Date.now(),
        model: resolvedModel,
        effort,
      }

      const next = [...prev]
      next[threadIndex] = updatedThread
      return next
    })
  }, [messages, activeThreadId, resolvedModel, effort])

  // Persist threads to storage only when streaming completes or fails to prevent storage thrashing
  React.useEffect(() => {
    if (status === "ready" || status === "error") {
      if (threads.length > 0) {
        saveThreads(threads, userId)
      }
    }
  }, [status, threads, userId])

  const handleSendMessage = React.useCallback(
    (text: string, files?: FileUIPart[]) => {
      const isNewConversation = !activeThreadId || messages.length === 0
      let targetThreadId = activeThreadId

      if (isNewConversation) {
        targetThreadId = `thread_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
        const title = generateThreadTitle(
          text,
          files?.[0]?.filename || "New conversation"
        )

        const newThread: ChatThread = {
          id: targetThreadId,
          title,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
          model: resolvedModel,
          effort,
        }

        setActiveThreadId(targetThreadId)
        setThreads((prev) => {
          const next = [
            newThread,
            ...prev.filter((t) => t.id !== targetThreadId),
          ]
          saveThreads(next, userId)
          return next
        })

        if (typeof window !== "undefined") {
          const url = new URL(window.location.href)
          url.searchParams.set("thread", targetThreadId)
          window.history.replaceState(null, "", url.toString())
        }
      }

      sendMessage(files && files.length > 0 ? { text, files } : { text }, {
        body: { model: resolvedModel, effort },
      })
    },
    [
      activeThreadId,
      messages.length,
      resolvedModel,
      effort,
      userId,
      sendMessage,
    ]
  )

  const handleSelectThread = React.useCallback(
    (thread: ChatThread) => {
      setActiveThreadId(thread.id)
      setMessages(thread.messages)
      if (thread.model && models.some((m) => m.id === thread.model)) {
        setModel(thread.model)
      }
      if (thread.effort) {
        setEffort(thread.effort)
      }
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href)
        url.searchParams.set("thread", thread.id)
        window.history.replaceState(null, "", url.toString())
      }
    },
    [models, setMessages]
  )

  const handleNewThread = React.useCallback(() => {
    setActiveThreadId(null)
    setMessages([])
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href)
      url.searchParams.delete("thread")
      window.history.replaceState(null, "", url.toString())
    }
  }, [setMessages])

  const handleRenameThread = React.useCallback(
    (threadId: string, newTitle: string) => {
      setThreads((prev) => {
        const next = prev.map((t) =>
          t.id === threadId ? { ...t, title: newTitle } : t
        )
        saveThreads(next, userId)
        return next
      })
    },
    [userId]
  )

  const handleDeleteThread = React.useCallback(
    (threadId: string) => {
      setThreads((prev) => {
        const next = prev.filter((t) => t.id !== threadId)
        saveThreads(next, userId)
        return next
      })
      if (activeThreadId === threadId) {
        handleNewThread()
      }
    },
    [activeThreadId, userId, handleNewThread]
  )

  const currentModel = models.find((m) => m.id === resolvedModel) ?? {
    id: resolvedModel,
    name: resolvedModel.split("/").pop() || resolvedModel,
    contextLimit: getModelContextLimit(resolvedModel),
  }

  const totalTokens = React.useMemo(() => {
    return calculateConversationTokens(messages)
  }, [messages])

  const lastMessage = messages.at(-1)
  const pendingQuestion =
    lastMessage?.role === "assistant"
      ? lastMessage.parts.find(
          (part): part is Extract<typeof part, { type: "tool-ask_user" }> =>
            part.type === "tool-ask_user" &&
            (part.state === "input-streaming" ||
              part.state === "input-available")
        )
      : undefined

  return (
    <div className="relative mx-auto flex size-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      <ChatHeader
        threads={threads}
        activeThreadId={activeThreadId}
        onSelectThread={handleSelectThread}
        onNewThread={handleNewThread}
        onRenameThread={handleRenameThread}
        onDeleteThread={handleDeleteThread}
        isBusy={isBusy}
        totalTokens={totalTokens}
        contextLimit={currentModel?.contextLimit ?? 131072}
        modelName={currentModel?.name}
      />
      {messages.length === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6">
          <Empty className="max-w-md">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MessageCircleDashedIcon />
              </EmptyMedia>
              <EmptyTitle className="text-lg">What should we build?</EmptyTitle>
              <EmptyDescription>
                The agent can read your code, run commands and make changes.
                Press send to start.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent className="gap-4">
              <Suggestions onSelect={(prompt) => handleSendMessage(prompt)} />
            </EmptyContent>
          </Empty>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <MessageScrollerProvider autoScroll scrollMargin={72}>
            <MessageScroller className="size-full">
              <MessageScrollerViewport>
                <MessageScrollerContent className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-3 py-4 sm:px-6 sm:py-6">
                  {messages
                    .filter((message) => {
                      if (message.role === "user") {
                        return message.parts.some(
                          (part) =>
                            (part.type === "text" &&
                              part.text.trim().length > 0) ||
                            part.type === "file"
                        )
                      }
                      return (
                        message.parts.length > 0 ||
                        (isBusy && message.id === lastMessage?.id)
                      )
                    })
                    .map((message, index) => (
                      <React.Fragment key={message.id}>
                        <MessageScrollerItem
                          messageId={message.id}
                          scrollAnchor={message.role === "user"}
                          className="scroll-mt-6"
                        >
                          <ChatMessage
                            message={message}
                            isStreaming={
                              isBusy && message.id === lastMessage?.id
                            }
                            onRetry={
                              !isBusy &&
                              message.role === "assistant" &&
                              message.id === lastMessage?.id
                                ? () => {
                                    clearError?.()
                                    regenerate({
                                      messageId: message.id,
                                      body: { model: resolvedModel, effort },
                                    })
                                  }
                                : undefined
                            }
                          />
                        </MessageScrollerItem>
                        {message.role === "assistant" &&
                          !isBusy &&
                          index < messages.length - 1 && (
                            <MessageScrollerItem
                              messageId={`checkpoint-${message.id}`}
                            >
                              <Checkpoint
                                onRestore={() =>
                                  setMessages(messages.slice(0, index + 1))
                                }
                              />
                            </MessageScrollerItem>
                          )}
                      </React.Fragment>
                    ))}
                  {status === "submitted" && lastMessage?.role === "user" && (
                    <MessageScrollerItem messageId="thinking">
                      <Message align="start">
                        <MessageContent>
                          <Trace>
                            <TraceLine status="running">
                              <TraceIcon>
                                <StatusIcon status="running" />
                              </TraceIcon>
                              <TraceTitle>Thinking</TraceTitle>
                            </TraceLine>
                          </Trace>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton className="right-4 bottom-4" />
            </MessageScroller>
          </MessageScrollerProvider>
        </div>
      )}

      <div className="shrink-0 px-3 pt-2 pb-4 sm:px-6 sm:pb-6">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-2">
          {error && (
            <Alert
              variant="destructive"
              className="flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <AlertTitle>Request failed</AlertTitle>
                <AlertDescription className="wrap-break-word">
                  {error.message}
                </AlertDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 bg-transparent hover:bg-destructive/10"
                onClick={() => {
                  clearError?.()
                  regenerate({
                    body: { model: resolvedModel, effort },
                  })
                }}
              >
                <RefreshCcwIcon data-icon="inline-start" />
                Retry
              </Button>
            </Alert>
          )}

          {pendingQuestion ? (
            <QuestionCard
              part={pendingQuestion}
              onAnswer={(toolCallId, answer) =>
                addToolOutput({
                  tool: "ask_user",
                  toolCallId,
                  output: answer,
                  options: { body: { model: resolvedModel, effort } },
                })
              }
            />
          ) : (
            <PromptForm
              models={models}
              model={resolvedModel}
              onModelChange={setModel}
              effort={effort}
              onEffortChange={setEffort}
              isBusy={isBusy}
              commands={CHAT_COMMANDS}
              mentions={CHAT_MENTIONS}
              contextActions={CHAT_CONTEXT_ACTIONS}
              onSubmit={handleSendMessage}
              onStop={() => stop()}
            />
          )}
        </div>
      </div>
    </div>
  )
}
