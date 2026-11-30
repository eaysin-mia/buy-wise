import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from '#infra/env.js';
import type { SafeFetcher } from '#infra/safe-fetcher.service.js';
import { TavilySearchProvider } from '../search/providers/tavily.provider.js';
import {
  SearchAuthError,
  SearchRateLimitError,
  SearchUnavailableError,
} from '../search/search.errors.js';
import { createSearchPort } from '../search/search.factory.js';

function createMockConfig(
  values: Partial<Record<keyof ApiEnv, unknown>>,
): ConfigService<ApiEnv, true> {
  return {
    get: (key: keyof ApiEnv) => values[key],
  } as unknown as ConfigService<ApiEnv, true>;
}

function createMockSafeFetcher(impl: SafeFetcher['fetch']): SafeFetcher {
  return {
    fetch: vi.fn(impl),
  } as unknown as SafeFetcher;
}

describe('TavilySearchProvider', () => {
  it('reports configured state from TAVILY_API_KEY', () => {
    const unconfigured = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: undefined }),
      createMockSafeFetcher(vi.fn()),
    );
    expect(unconfigured.isConfigured()).toBe(false);

    const configured = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-test-key' }),
      createMockSafeFetcher(vi.fn()),
    );
    expect(configured.isConfigured()).toBe(true);
  });

  it('throws SearchAuthError when TAVILY_API_KEY is missing', async () => {
    const provider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: undefined }),
      createMockSafeFetcher(vi.fn()),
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
    const fetcher = { fetch: fetchMock } as unknown as SafeFetcher;

    const provider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-test-key' }),
      fetcher,
    );

    const results = await provider.search('soundcore liberty 4', { limit: 3 });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.tavily.com/search',
      expect.objectContaining({
        method: 'POST',
        allowedHosts: ['api.tavily.com'],
      }),
    );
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

  it('translates 429 with Retry-After into SearchRateLimitError', async () => {
    const fetcher = createMockSafeFetcher(async () => ({
      status: 429,
      headers: new Headers({ 'retry-after': '12' }),
      text: 'rate limited',
    }));

    const provider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-test-key' }),
      fetcher,
    );

    await expect(provider.search('query')).rejects.toMatchObject({
      name: SearchRateLimitError.name,
      retryAfterMs: 12_000,
    });
  });

  it('translates 401/403 into SearchAuthError and 5xx/invalid JSON/schema mismatch into SearchUnavailableError', async () => {
    const authFetcher = createMockSafeFetcher(async () => ({
      status: 401,
      headers: new Headers(),
      text: 'unauthorized',
    }));
    const authProvider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-bad' }),
      authFetcher,
    );
    await expect(authProvider.search('query')).rejects.toThrow(SearchAuthError);

    const serverFetcher = createMockSafeFetcher(async () => ({
      status: 502,
      headers: new Headers(),
      text: 'bad gateway',
    }));
    const serverProvider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-key' }),
      serverFetcher,
    );
    await expect(serverProvider.search('query')).rejects.toThrow(
      SearchUnavailableError,
    );

    const invalidSchemaFetcher = createMockSafeFetcher(async () => ({
      status: 200,
      headers: new Headers(),
      text: JSON.stringify({ results: [{ title: '' }] }),
    }));
    const invalidSchemaProvider = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-key' }),
      invalidSchemaFetcher,
    );
    await expect(invalidSchemaProvider.search('query')).rejects.toThrow(
      SearchUnavailableError,
    );
  });
});

describe('createSearchPort', () => {
  it('returns TavilySearchProvider when SEARCH_PROVIDER is TAVILY', () => {
    const tavily = new TavilySearchProvider(
      createMockConfig({ TAVILY_API_KEY: 'tvly-key' }),
      createMockSafeFetcher(vi.fn()),
    );
    const port = createSearchPort(
      createMockConfig({ SEARCH_PROVIDER: 'TAVILY' }),
      tavily,
    );
    expect(port).toBe(tavily);
  });
});
