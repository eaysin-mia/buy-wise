// @vitest-environment node
import { describe, expect, it } from "vitest"

import type { ChatUIMessage } from "@/modules/ai-agents/dtos/thread.dto"
import {
  calculateConversationTokens,
  estimateTextTokens,
} from "@/modules/ai-agents/utils/tokens"

describe("tokens utility", () => {
  it("estimates tokens at ~4 chars per token", () => {
    expect(estimateTextTokens("")).toBe(0)
    expect(estimateTextTokens("abcd")).toBe(1)
    expect(estimateTextTokens("hello world")).toBe(3)
  })

  it("uses exact assistant usage metadata plus trailing messages", () => {
    const messages: ChatUIMessage[] = [
      {
        id: "m1",
        role: "user",
        parts: [{ type: "text", text: "Hi" }],
      },
      {
        id: "m2",
        role: "assistant",
        parts: [{ type: "text", text: "Hello!" }],
        metadata: {
          usage: { totalTokens: 120 },
        },
      },
      {
        id: "m3",
        role: "user",
        parts: [{ type: "text", text: "12345678" }], // 4 envelope + 2 text = 6
      },
    ]

    expect(calculateConversationTokens([])).toBe(0)
    expect(calculateConversationTokens(messages)).toBe(126)
  })
})
