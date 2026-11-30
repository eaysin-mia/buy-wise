import { ConfigService } from '@nestjs/config';
import type { ApiEnv } from '#infra/env.js';
import type { SearchPort } from './search.port.js';
import { TavilySearchProvider } from './providers/tavily.provider.js';

export function createSearchPort(
  config: ConfigService<ApiEnv, true>,
  tavily: TavilySearchProvider,
): SearchPort {
  const provider = config.get('SEARCH_PROVIDER', { infer: true });
  switch (provider) {
    case 'TAVILY':
      return tavily;
    default: {
      const exhaustive: never = provider;
      throw new Error(`Unsupported SEARCH_PROVIDER: ${String(exhaustive)}`);
    }
  }
}
