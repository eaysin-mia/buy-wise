import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InfraModule } from '#infra/infra.module.js';
import { TavilySearchProvider } from './search/providers/tavily.provider.js';
import { createSearchPort } from './search/search.factory.js';
import { SEARCH_PORT } from './search/search.port.js';

@Module({
  imports: [InfraModule],
  providers: [
    TavilySearchProvider,
    {
      provide: SEARCH_PORT,
      inject: [ConfigService, TavilySearchProvider],
      useFactory: createSearchPort,
    },
  ],
  exports: [SEARCH_PORT],
})
export class IngestionModule {}
