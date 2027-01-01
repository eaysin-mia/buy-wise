import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ApiEnv } from '../../src/infra/env.js';
import { GeminiProvider } from '../../src/modules/ai/llm/providers/gemini.provider.js';

const liveEnabled =
  new ConfigService<Record<string, string>, true>().get(
    'EVAL_LIVE_PROVIDER',
  ) === '1';

describe.runIf(liveEnabled)('opt-in live provider smoke', () => {
  it('gets a bounded structured response from Gemini', async () => {
    const provider = new GeminiProvider(new ConfigService<ApiEnv, true>());
    expect(provider.isConfigured()).toBe(true);
    const result = await provider.generate({
      schema: z.object({ ok: z.boolean() }),
      system: 'Return only a structured JSON object.',
      input: { request: 'Return ok true.' },
      promptVersion: 'evaluation-live-smoke.v1',
      temperature: 0,
      timeoutMs: 10_000,
    });
    expect(result.data.ok).toBe(true);
  });
});
