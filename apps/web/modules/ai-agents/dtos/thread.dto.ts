import { type InferUITools, type UIDataTypes, type UIMessage } from "ai"

import type { askUser } from "@/modules/ai-agents/tools/ask_user"
import type { githubRepo } from "@/modules/ai-agents/tools/github_repo"

export type ChatUIMessage = UIMessage<
  {
    // Milliseconds per reasoning part, keyed by its index in the message.
    reasoningDurations?: Record<number, number>
    usage?: {
      promptTokens?: number
      completionTokens?: number
      totalTokens?: number
    }
  },
  UIDataTypes,
  InferUITools<{
    github_repo: typeof githubRepo
    ask_user: typeof askUser
  }> & {
    web_search: {
      input: { query?: string }
      output: unknown
    }
  }
>

export type ChatMessagePart = ChatUIMessage["parts"][number]

export type TextMessagePart = Extract<ChatMessagePart, { type: "text" }>

export type ReasoningMessagePart = Extract<
  ChatMessagePart,
  { type: "reasoning" }
>

export type SourceUrlPart = Extract<ChatMessagePart, { type: "source-url" }>

export type GithubRepoToolPart = Extract<
  ChatMessagePart,
  { type: "tool-github_repo" }
>

export type AskUserToolPart = Extract<
  ChatMessagePart,
  { type: "tool-ask_user" }
>

export type WebSearchToolPart = Extract<
  ChatMessagePart,
  { type: "tool-web_search" }
>

export interface ChatThread {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatUIMessage[]
  model?: string
  effort?: string
}
