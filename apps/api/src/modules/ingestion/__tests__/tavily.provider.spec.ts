import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '#infra/env.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { TavilySearchProvider } from '../search/providers/tavily.provider.js';
import {
  SearchAuthError,
  SearchRateLimitError,
  SearchUnavailableError,
} from '../search/search.errors.js';
import { createSearchPort } from '../search/search.factory.js';

async function createProvider(
  envValues: Partial<Record<keyof ApiEnv, unknown>>,
  fetchImpl: SafeFetcher['fetch'],
): Promise<TavilySearchProvider> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      TavilySearchProvider,
      {
        provide: ConfigService,
        useValue: new ConfigService<ApiEnv, true>(envValues),
      },
      {
        provide: SafeFetcher,
        useValue: { fetch: vi.fn(fetchImpl) },
      },
    ],
  }).compile();
  return moduleRef.get(TavilySearchProvider);
}

describe('TavilySearchProvider', () => {
  it('reports configured state from TAVILY_API_KEY', async () => {
    const unconfigured = await createProvider(
      { TAVILY_API_KEY: undefined },
      vi.fn(),
    );
    expect(unconfigured.isConfigured()).toBe(false);

    const configured = await createProvider(
      { TAVILY_API_KEY: 'tvly-test-key' },
      vi.fn(),
    );
    expect(configured.isConfigured()).toBe(true);
  });

  it('throws SearchAuthError when TAVILY_API_KEY is missing', async () => {
    const provider = await createProvider(
      { TAVILY_API_KEY: undefined },
      vi.fn(),
    );

    await expect(provider.search('best budget earbuds')).rejects.toThrow(
      SearchAuthError,
    );
  });

  it('routes through SafeFetcher and maps Tavily response to NormalizedSearchResult[]', async () => {
    const fetchMock = vi.fn<SafeFetcher['fetch']>(async () => ({
      status: 200,
      headers: new Headers(),
      text: JSON.stringify({
        results: [
          {
            title: 'Soundcore Liberty 4 Review',
            url: 'https://example.com/review',
            content: 'Strong ANC for the price.',
            published_date: '2026-01-10',
            score: 0.92,
          },
        ],
      }),
    }));

    const provider = await createProvider(
      { TAVILY_API_KEY: 'tvly-test-key' },
      fetchMock,
    );

    const results = await provider.search('soundcore liberty 4', {
      limit: 3,
      country: 'BD',
      timeoutMs: 15_000,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.tavily.com/search',
      expect.objectContaining({
        method: 'POST',
        allowedHosts: ['api.tavily.com'],
        respectsRobotsTxt: false,
        timeoutMs: 15_000,
      }),
    );
    const callBody = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}'),
    ) as Record<string, unknown>;
    expect(callBody).toMatchObject({
      search_depth: 'advanced',
      chunks_per_source: 3,
      country: 'bangladesh',
    });
    expect(results).toEqual([
      {
        title: 'Soundcore Liberty 4 Review',
        url: 'https://example.com/review',
        snippet: 'Strong ANC for the price.',
        publishedAt: '2026-01-10',
        score: 0.92,
      },
    ]);
  });

  it('sends targeted query and chunks_per_source in extract()', async () => {
    const fetchMock = vi.fn<SafeFetcher['fetch']>(async () => ({
      status: 200,
      headers: new Headers(),
      text: JSON.stringify({
        results: [
          {
            url: 'https://www.startech.com.bd/keychron-m6-mouse',
            raw_content: 'Price 6,500৳ In Stock',
          },
        ],
      }),
    }));

    const provider = await createProvider(
      { TAVILY_API_KEY: 'tvly-test-key' },
      fetchMock,
    );

    const extracted = await provider.extract(
      ['https://www.startech.com.bd/keychron-m6-mouse'],
      { query: 'Keychron M6 price BDT', chunksPerSource: 3 },
    );

    expect(extracted).toEqual([
      {
        url: 'https://www.startech.com.bd/keychron-m6-mouse',
        rawContent: 'Price 6,500৳ In Stock',
      },
    ]);
    const callBody = JSON.parse(
      String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}'),
    ) as Record<string, unknown>;
    expect(callBody).toMatchObject({
      query: 'Keychron M6 price BDT',
      chunks_per_source: 3,
      format: 'markdown',
    });
  });

  it('translates 429 with Retry-After into SearchRateLimitError', async () => {
    const provider = await createProvider(
      { TAVILY_API_KEY: 'tvly-test-key' },
      async () => ({
        status: 429,
        headers: new Headers({ 'retry-after': '12' }),
        text: 'rate limited',
      }),
    );

    await expect(provider.search('query')).rejects.toMatchObject({
      name: SearchRateLimitError.name,
      retryAfterMs: 12_000,
    });
  });

  it('translates 401/403 into SearchAuthError and 5xx/invalid JSON/schema mismatch into SearchUnavailableError', async () => {
    const authProvider = await createProvider(
      { TAVILY_API_KEY: 'tvly-bad' },
      async () => ({
        status: 401,
        headers: new Headers(),
        text: 'unauthorized',
      }),
    );
    await expect(authProvider.search('query')).rejects.toThrow(SearchAuthError);

    const serverProvider = await createProvider(
      { TAVILY_API_KEY: 'tvly-key' },
      async () => ({
        status: 502,
        headers: new Headers(),
        text: 'bad gateway',
      }),
    );
    await expect(serverProvider.search('query')).rejects.toThrow(
      SearchUnavailableError,
    );

    const invalidSchemaProvider = await createProvider(
      { TAVILY_API_KEY: 'tvly-key' },
      async () => ({
        status: 200,
        headers: new Headers(),
        text: JSON.stringify({ results: [{ title: '' }] }),
      }),
    );
    await expect(invalidSchemaProvider.search('query')).rejects.toThrow(
      SearchUnavailableError,
    );
  });
});

describe('createSearchPort', () => {
  it('returns TavilySearchProvider when SEARCH_PROVIDER is TAVILY', async () => {
    const tavily = await createProvider(
      { TAVILY_API_KEY: 'tvly-key' },
      vi.fn(),
    );
    const port = createSearchPort(
      new ConfigService<ApiEnv, true>({ SEARCH_PROVIDER: 'TAVILY' }),
      tavily,
    );
    expect(port).toBe(tavily);
  });
});
