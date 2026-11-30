export const SEARCH_PORT = Symbol('SEARCH_PORT');

export type SearchOptions = {
  limit?: number;
  includeDomains?: string[];
  excludeDomains?: string[];
};

export type NormalizedSearchResult = {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
  score?: number;
};

export interface SearchPort {
  readonly name: string;
  isConfigured(): boolean;
  search(
    query: string,
    opts?: SearchOptions,
  ): Promise<NormalizedSearchResult[]>;
}
