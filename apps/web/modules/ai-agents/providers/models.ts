export interface GatewayModel {
  id: string
  name: string
  contextLimit: number
}

// Recommended free models on OpenRouter with function calling & reasoning support.
export const MODELS: GatewayModel[] = [
  {
    id: "nvidia/nemotron-3.5-super-vl:free",
    name: "Nemotron 3.5 Super VL (Free)",
    contextLimit: 131072,
  },
  {
    id: "nvidia/nemotron-3.5-lightning:free",
    name: "Nemotron 3.5 Lightning (Free)",
    contextLimit: 131072,
  },
  {
    id: "recursive/flint-v1.0:free",
    name: "Recursive Flint (Free)",
    contextLimit: 131072,
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    name: "Nemotron 3 Ultra (Free)",
    contextLimit: 131072,
  },
  {
    id: "google/gemma-4-26b-a4b-it:free",
    name: "Gemma 4 26B (Free)",
    contextLimit: 131072,
  },
  {
    id: "google/gemma-4-31b-it:free",
    name: "Gemma 4 31B (Free)",
    contextLimit: 131072,
  },
]

export const DEFAULT_MODEL =
  MODELS[0]?.id || "nvidia/nemotron-3.5-super-vl:free"

export function isModelAllowed(id: string): boolean {
  if (!id || typeof id !== "string") return false
  if (MODELS.some((model) => model.id === id)) return true
  // Allow any valid provider/model identifier (e.g. "openai/gpt-4o", "anthropic/claude-3.7-sonnet")
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.:-]+$/.test(id)
}

export function getModelContextLimit(modelId: string): number {
  const model = MODELS.find((m) => m.id === modelId)
  if (model?.contextLimit) return model.contextLimit

  const lower = modelId.toLowerCase()
  if (lower.includes("1m") || lower.includes("1000k")) return 1000000
  if (lower.includes("200k") || lower.includes("claude")) return 200000
  if (
    lower.includes("128k") ||
    lower.includes("gpt-4") ||
    lower.includes("llama-3")
  )
    return 128000
  if (lower.includes("32k") || lower.includes("gemma-2-27b")) return 32768
  if (lower.includes("16k")) return 16384
  if (lower.includes("8k")) return 8192

  return 131072
}
