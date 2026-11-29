import "server-only"

import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  validateUIMessages,
} from "ai"

import { env } from "@/infra/env"
import { ValidationError } from "@/infra/errors/app-error"
import { logger } from "@/infra/logger/logger"
import { type ChatUIMessage } from "@/modules/ai-agents/dtos/thread.dto"
import {
  DEFAULT_MODEL,
  isModelAllowed,
} from "@/modules/ai-agents/providers/models"
import { getTools } from "@/modules/ai-agents/tools"
import { getChatModel } from "@/modules/ai-agents/providers/openrouter.provider"
import { DEFAULT_CHAT_SYSTEM_PROMPT } from "@/modules/ai-agents/prompts/chat.prompt"

const MAX_OUTPUT_TOKENS = 8192

export async function runChatStreamWorkflow(
  body: unknown,
  abortSignal?: AbortSignal
): Promise<Response> {
  const model = (body as { model?: unknown })?.model
  const modelId = typeof model === "string" ? model : DEFAULT_MODEL

  if (!isModelAllowed(modelId)) {
    throw new ValidationError(`Model ${modelId} is not available.`)
  }

  const tools = getTools(modelId)

  let messages: ChatUIMessage[]
  try {
    messages = await validateUIMessages<ChatUIMessage>({
      messages: (body as { messages?: unknown })?.messages,
      tools: tools as Parameters<typeof validateUIMessages>[0]["tools"],
    })
  } catch {
    throw new ValidationError("Invalid messages.")
  }

  const effort = (body as { effort?: unknown })?.effort
  const reasoningEffort =
    typeof effort === "string" && ["low", "medium", "high"].includes(effort)
      ? (effort as "low" | "medium" | "high")
      : undefined

  const result = streamText({
    model: getChatModel(modelId),
    system: DEFAULT_CHAT_SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools,
    stopWhen: isStepCount(5),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    abortSignal,
    providerOptions: reasoningEffort
      ? {
          openai: { reasoningEffort },
        }
      : undefined,
  })

  const lastMessage = messages.at(-1)
  let reasoningCount =
    lastMessage?.role === "assistant"
      ? lastMessage.parts.filter((part) => part.type === "reasoning").length
      : 0
  const previousDurations =
    lastMessage?.role === "assistant" &&
    lastMessage.metadata &&
    typeof lastMessage.metadata === "object" &&
    "reasoningDurations" in lastMessage.metadata &&
    typeof lastMessage.metadata.reasoningDurations === "object" &&
    lastMessage.metadata.reasoningDurations !== null
      ? (lastMessage.metadata.reasoningDurations as Record<string, number>)
      : {}
  const reasoningStarts = new Map<string, { index: number; time: number }>()

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      sendSources: true,
      messageMetadata: ({ part }) => {
        if (part.type === "reasoning-start") {
          reasoningStarts.set(part.id, {
            index: reasoningCount++,
            time: Date.now(),
          })
        }

        const start =
          part.type === "reasoning-end"
            ? reasoningStarts.get(part.id)
            : undefined

        if (start) {
          return {
            reasoningDurations: {
              ...previousDurations,
              [start.index]: Date.now() - start.time,
            },
          }
        }

        if (part.type === "finish" && "usage" in part && part.usage) {
          const usage = part.usage as {
            promptTokens?: number
            completionTokens?: number
            totalTokens?: number
          }
          return {
            usage: {
              promptTokens: usage.promptTokens,
              completionTokens: usage.completionTokens,
              totalTokens: usage.totalTokens,
            },
          }
        }

        return undefined
      },
      onError: (err) => {
        logger.error("Chat stream error", {
          modelId,
          error: err instanceof Error ? err.message : String(err),
        })
        if (!env.OPENROUTER_API_KEY && !env.AI_GATEWAY_API_KEY) {
          return "API key missing. Please add OPENROUTER_API_KEY to your .env.local file."
        }
        if (err && typeof err === "object") {
          const message =
            "message" in err && typeof err.message === "string"
              ? err.message
              : ""
          if (
            message.includes("429") ||
            message.toLowerCase().includes("rate limit")
          ) {
            return `Rate limit reached for ${modelId} upstream. Please switch to another model or try again in a moment.`
          }
          if (
            message.includes("404") ||
            message.toLowerCase().includes("not found")
          ) {
            return `Model ${modelId} is not available on OpenRouter or was not found. Please pick another model.`
          }
          if (
            message.includes("402") ||
            message.toLowerCase().includes("credit") ||
            message.toLowerCase().includes("balance")
          ) {
            return "Insufficient OpenRouter credits for this paid model. Please top up your OpenRouter account or select a free model."
          }
          if (message) {
            return message
          }
        }
        return "Something went wrong. Please try again."
      },
    }),
  })
}
