import "server-only"

import { createOpenAI } from "@ai-sdk/openai"

import { env } from "@/infra/env"

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: env.OPENROUTER_API_KEY,
  headers: {
    "HTTP-Referer": env.BETTER_AUTH_URL,
    "X-Title": "Next Monorepo Chat",
  },
})

export function getChatModel(modelId: string) {
  return env.OPENROUTER_API_KEY ? openrouter(modelId) : modelId
}
