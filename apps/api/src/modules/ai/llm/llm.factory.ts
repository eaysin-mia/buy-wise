import type { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type { LlmPort } from './llm.port.js';
import { GeminiProvider } from './providers/gemini.provider.js';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider.js';
import { OpenRouterProvider } from './providers/openrouter.provider.js';

export function createPrimaryLlmPort(
  config: ConfigService<ApiEnv, true>,
  gemini: GeminiProvider,
  openrouter: OpenRouterProvider,
): LlmPort {
  const provider = config.get('LLM_PRIMARY_PROVIDER', { infer: true });
  switch (provider) {
    case 'GEMINI':
      return gemini;
    case 'OPENROUTER':
      return openrouter;
    default: {
      const exhaustive: never = provider;
      throw new Error(
        `Unsupported LLM_PRIMARY_PROVIDER: ${String(exhaustive)}`,
      );
    }
  }
}

export function createFallbackLlmPort(
  config: ConfigService<ApiEnv, true>,
  openrouter: OpenRouterProvider,
  openAiCompatible: OpenAiCompatibleProvider,
): LlmPort {
  const provider = config.get('LLM_FALLBACK_PROVIDER', { infer: true });
  switch (provider) {
    case 'OPENROUTER':
      return openrouter;
    case 'OPENAI_COMPATIBLE':
      return openAiCompatible;
    default: {
      const exhaustive: never = provider;
      throw new Error(
        `Unsupported LLM_FALLBACK_PROVIDER: ${String(exhaustive)}`,
      );
    }
  }
}
