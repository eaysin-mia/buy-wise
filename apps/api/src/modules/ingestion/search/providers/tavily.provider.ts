import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import { parseRetryAfterMs } from '#infra/http/parse-retry-after.js';
import { SafeFetcher } from '#infra/safe-fetcher.service.js';
import type {
  ExtractedPageContent,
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

    let response: { status: number; headers: Headers; text: string };
    try {
      response = await this.safeFetcher.fetch(TAVILY_SEARCH_URL, {
        method: 'POST',
        allowedHosts: TAVILY_ALLOWED_HOSTS,
        respectsRobotsTxt: false,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          query,
          max_results: opts.limit ?? 5,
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

  async extract(urls: readonly string[]): Promise<ExtractedPageContent[]> {
    const cleanUrls = urls.slice(0, 5);
    if (cleanUrls.length === 0) return [];

    const apiKey = this.config.get('TAVILY_API_KEY', { infer: true });
    if (!apiKey) {
      throw new SearchAuthError('TAVILY_API_KEY is not configured');
    }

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
        body: JSON.stringify({ urls: cleanUrls }),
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
