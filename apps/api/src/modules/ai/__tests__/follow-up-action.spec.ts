import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { AiService } from '../application/ai.service.js';
import { AiRateLimitError } from '../domain/ai.errors.js';
import { LlmRouterService } from '../llm/llm.router.js';
import { EmbeddingRepository } from '../repositories/embedding.repository.js';

async function makeAiService(
  generateImpl: ReturnType<typeof vi.fn>,
): Promise<AiService> {
  const mod = await Test.createTestingModule({
    providers: [
      AiService,
      {
        provide: LlmRouterService,
        useValue: { generate: generateImpl, embed: vi.fn() },
      },
      { provide: EmbeddingRepository, useValue: {} },
    ],
  }).compile();
  return mod.get(AiService);
}

describe('AiService.extractFollowUpAction', () => {
  it('extracts CREATE_PRICE_ALERT parameters and channels without passing evidence snippets', async () => {
    const generate = vi.fn().mockResolvedValueOnce({
      modelInfo: {
        provider: 'openrouter',
        model: 'test-model',
        promptVersion: 'follow-up-action.v1',
      },
      data: {
        actionType: 'CREATE_PRICE_ALERT',
        productQuery: 'Galaxy A55',
        alertType: 'TARGET_PRICE',
        targetPriceMinor: 4000000,
        currency: 'BDT',
        channels: ['EMAIL'],
      },
    });

    const service = await makeAiService(generate);
    const result = await service.extractFollowUpAction({
      userMessage: 'Alert me by email if Galaxy A55 drops below 40000 BDT',
      sessionProducts: [
        {
          productId: '65f1a2b3c4d5e6f7a8b9c001',
          name: 'Samsung Galaxy A55',
          slug: 'samsung-galaxy-a55',
        },
      ],
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
    });

    expect(result.data.actionType).toBe('CREATE_PRICE_ALERT');
    expect(result.data.targetPriceMinor).toBe(4000000);
    expect(result.data.channels).toEqual(['EMAIL']);
    expect(generate).toHaveBeenCalledWith(
      expect.objectContaining({
        temperature: 0,
        promptVersion: 'follow-up-action.v1',
        input: {
          userMessage: 'Alert me by email if Galaxy A55 drops below 40000 BDT',
          sessionProducts: [
            { name: 'Samsung Galaxy A55', slug: 'samsung-galaxy-a55' },
          ],
          defaultCountry: 'BD',
          defaultCurrency: 'BDT',
        },
      }),
    );
  });

  it('extracts SET_USER_PREFERENCE, SAVE_PRODUCT, INGEST_PRODUCT_URL, REFRESH_PRODUCT, and COMPARE_VARIANTS', async () => {
    const cases = [
      {
        actionType: 'SET_USER_PREFERENCE' as const,
        preferencePatch: { notifications: { email: true, inApp: true } },
      },
      {
        actionType: 'SAVE_PRODUCT' as const,
        productQuery: 'Galaxy A55',
      },
      {
        actionType: 'INGEST_PRODUCT_URL' as const,
        url: 'https://www.startech.com.bd/samsung-galaxy-a55',
      },
      {
        actionType: 'REFRESH_PRODUCT' as const,
        productQuery: 'Galaxy A55',
      },
      {
        actionType: 'COMPARE_VARIANTS' as const,
        productNames: ['Galaxy A55', 'OnePlus Nord CE 5'],
      },
    ];

    for (const payload of cases) {
      const generate = vi.fn().mockResolvedValueOnce({
        modelInfo: {
          provider: 'openrouter',
          model: 'test-model',
          promptVersion: 'follow-up-action.v1',
        },
        data: payload,
      });
      const service = await makeAiService(generate);
      const res = await service.extractFollowUpAction({
        userMessage: `Run ${payload.actionType}`,
        sessionProducts: [],
        defaultCountry: 'BD',
        defaultCurrency: 'BDT',
      });
      expect(res.data.actionType).toBe(payload.actionType);
    }
  });

  it('falls back safely to NONE when the LLM provider is rate-limited', async () => {
    const generate = vi
      .fn()
      .mockRejectedValueOnce(new AiRateLimitError('Rate limited'));
    const service = await makeAiService(generate);

    const res = await service.extractFollowUpAction({
      userMessage: 'Does it have OIS?',
      sessionProducts: [],
      defaultCountry: 'BD',
      defaultCurrency: 'BDT',
    });

    expect(res.data.actionType).toBe('NONE');
  });
});
