import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import type {
  ExtractedPageContent,
  ExtractOptions,
  NormalizedSearchResult,
  SearchOptions,
  SearchPort,
} from '../search.port.js';
import {
  SearchAuthError,
  SearchRateLimitError,
  SearchUnavailableError,
} from '../search.errors.js';
import {
  TavilyExtractResponseSchema,
  TavilySearchResponseSchema,
} from './tavily.schemas.js';

const TAVILY_SEARCH_URL = 'https://api.tavily.com/search';
const TAVILY_EXTRACT_URL = 'https://api.tavily.com/extract';
const TAVILY_ALLOWED_HOSTS = ['api.tavily.com'] as const;
const MAX_TAVILY_QUERY_CHARS = 400;

const TAVILY_COUNTRY_NAMES: Readonly<Record<string, string>> = {
  BD: 'bangladesh',
  US: 'united states',
  UK: 'united kingdom',
  GB: 'united kingdom',
  CA: 'canada',
  AU: 'australia',
  IN: 'india',
  DE: 'germany',
  SG: 'singapore',
};

@Injectable()
export class TavilySearchProvider implements SearchPort {
  readonly name = 'tavily';

  constructor(
    private readonly config: ConfigService<ApiEnv, true>,
    private readonly safeFetcher: SafeFetcher,
  ) {}

  isConfigured(): boolean {
    return Boolean(this.config.get('TAVILY_API_KEY', { infer: true }));
  }

  async search(
    query: string,
    opts: SearchOptions = {},
  ): Promise<NormalizedSearchResult[]> {
    const apiKey = this.config.get('TAVILY_API_KEY', { infer: true });
    if (!apiKey) {
      throw new SearchAuthError('TAVILY_API_KEY is not configured');
    }

    const searchDepth = opts.searchDepth ?? 'advanced';
    const supportsChunks = searchDepth === 'advanced' || searchDepth === 'fast';
    const countryName = opts.country
      ? TAVILY_COUNTRY_NAMES[opts.country.trim().toUpperCase()]
      : undefined;

    let response: { status: number; headers: Headers; text: string };
    try {
      response = await this.safeFetcher.fetch(TAVILY_SEARCH_URL, {
        method: 'POST',
        allowedHosts: TAVILY_ALLOWED_HOSTS,
        respectsRobotsTxt: false,
        timeoutMs: opts.timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          query: query.trim().slice(0, MAX_TAVILY_QUERY_CHARS),
          max_results: opts.limit ?? 5,
          search_depth: searchDepth,
          ...(supportsChunks
            ? { chunks_per_source: opts.chunksPerSource ?? 3 }
            : {}),
          ...(countryName ? { country: countryName } : {}),
          include_domains: opts.includeDomains,
          exclude_domains: opts.excludeDomains,
        }),
      });
    } catch (error) {
      throw new SearchUnavailableError(
        `Tavily request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    if (response.status === 429) {
      throw new SearchRateLimitError(
        `Tavily rate limit exceeded (429)`,
        parseRetryAfterMs(response.headers.get('retry-after')),
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new SearchAuthError(
        `Tavily authentication failed (${response.status})`,
      );
    }

    if (
      response.status >= 500 ||
      response.status < 200 ||
      response.status >= 300
    ) {
      throw new SearchUnavailableError(
        `Tavily API error (${response.status}): ${response.text.slice(0, 200)}`,
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(response.text);
    } catch {
      throw new SearchUnavailableError('Tavily returned invalid JSON');
    }

    const parsed = TavilySearchResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      throw new SearchUnavailableError(
        `Tavily response failed schema validation: ${parsed.error.message}`,
      );
    }

    return parsed.data.results.map((item) => ({
      title: item.title,
      url: item.url,
      snippet: item.content,
      publishedAt: item.published_date,
      score: item.score,
    }));
  }

  async extract(
    urls: readonly string[],
    opts: ExtractOptions = {},
  ): Promise<ExtractedPageContent[]> {
    const cleanUrls = urls.slice(0, 5);
    if (cleanUrls.length === 0) return [];

    const apiKey = this.config.get('TAVILY_API_KEY', { infer: true });
    if (!apiKey) {
      throw new SearchAuthError('TAVILY_API_KEY is not configured');
    }

    const trimmedQuery = opts.query?.trim().slice(0, MAX_TAVILY_QUERY_CHARS);

    let response: { status: number; headers: Headers; text: string };
    try {
      response = await this.safeFetcher.fetch(TAVILY_EXTRACT_URL, {
        method: 'POST',
        allowedHosts: TAVILY_ALLOWED_HOSTS,
        respectsRobotsTxt: false,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          urls: cleanUrls,
          extract_depth: opts.extractDepth ?? 'basic',
          format: 'markdown',
          ...(trimmedQuery
            ? {
                query: trimmedQuery,
                chunks_per_source: opts.chunksPerSource ?? 3,
              }
            : {}),
        }),
      });
    } catch {
      return [];
    }

    if (response.status < 200 || response.status >= 300) {
      return [];
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(response.text);
    } catch {
      return [];
    }

    const parsed = TavilyExtractResponseSchema.safeParse(rawJson);
    if (!parsed.success) {
      return [];
    }

    return parsed.data.results
      .filter((item) => Boolean(item.raw_content?.trim()))
      .map((item) => ({
        url: item.url,
        rawContent: item.raw_content ?? '',
      }));
  }
}
