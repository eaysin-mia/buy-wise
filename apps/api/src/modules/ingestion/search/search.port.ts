export const SEARCH_PORT = Symbol('SEARCH_PORT');

export type SearchDepth = 'ultra-fast' | 'fast' | 'basic' | 'advanced';

export type SearchOptions = {
  limit?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
  searchDepth?: SearchDepth;
  chunksPerSource?: number;
  country?: string;
  timeoutMs?: number;
};

export type ExtractOptions = {
  query?: string;
  chunksPerSource?: number;
  extractDepth?: 'basic' | 'advanced';
};

export type NormalizedSearchResult = {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
  score?: number;
};

export type ExtractedPageContent = {
  url: string;
  rawContent: string;
};

export interface SearchPort {
  readonly name: string;
  isConfigured(): boolean;
  search(
    query: string,
    opts?: SearchOptions,
  ): Promise<NormalizedSearchResult[]>;
  extract?(
    urls: readonly string[],
    opts?: ExtractOptions,
  ): Promise<ExtractedPageContent[]>;
}
