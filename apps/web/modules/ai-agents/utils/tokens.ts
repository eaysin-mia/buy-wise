import { type ChatUIMessage } from "@/modules/ai-agents/dtos/thread.dto"

/**
 * Estimates tokens for a given string (~4 characters per token for English and code).
 */
export function estimateTextTokens(text: string): number {
  if (!text) return 0
  return Math.ceil(text.length / 4)
}

/**
 * Calculates total tokens in conversation context.
 * Uses exact token usage from message metadata if available,
 * otherwise estimates based on message text, reasoning, tool calls, and attachments.
 */
export function calculateConversationTokens(messages: ChatUIMessage[]): number {
  if (!messages || messages.length === 0) {
    return 0
  }

  // Find the last assistant message that has exact usage reported by the model API
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (msg && msg.role === "assistant" && msg.metadata?.usage?.totalTokens) {
      let tokens = msg.metadata.usage.totalTokens

      // Add tokens of any messages that occurred after this assistant message
      for (let j = i + 1; j < messages.length; j++) {
        const nextMsg = messages[j]
        if (nextMsg) {
          tokens += estimateMessageTokens(nextMsg)
        }
      }
      return tokens
    }
  }

  // Baseline system prompt / tools definition overhead
  let total = 250

  for (const message of messages) {
    if (message) {
      total += estimateMessageTokens(message)
    }
  }

  return total
}

function estimateMessageTokens(message: ChatUIMessage): number {
  let count = 4 // Per-message envelope overhead

  for (const part of message.parts) {
    switch (part.type) {
      case "text":
        count += estimateTextTokens(part.text)
        break
      case "reasoning":
        count += estimateTextTokens(part.text)
        break
      case "file":
        // Images generally cost 800 - 1200 tokens
        if (part.mediaType?.startsWith("image/")) {
          count += 800
        } else {
          count += estimateTextTokens(part.url || "")
        }
        break
      case "tool-web_search":
      case "tool-github_repo":
      case "tool-ask_user": {
        const inputStr = JSON.stringify(
          (part as { input?: unknown }).input || ""
        )
        const outputStr = JSON.stringify(
          (part as { output?: unknown }).output || ""
        )
        count += Math.ceil((inputStr.length + outputStr.length) / 3.5)
        break
      }
      default:
        break
    }
  }

  return count
}
