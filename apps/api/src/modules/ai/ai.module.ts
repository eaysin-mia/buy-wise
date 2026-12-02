import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AiService } from './application/ai.service.js';
import {
  createFallbackLlmPort,
  createPrimaryLlmPort,
} from './llm/llm.factory.js';
import { LLM_FALLBACK_PORT, LLM_PRIMARY_PORT } from './llm/llm.port.js';
import { LlmRouterService } from './llm/llm.router.js';
import { GeminiProvider } from './llm/providers/gemini.provider.js';
import { OpenAiCompatibleProvider } from './llm/providers/openai-compatible.provider.js';
import { OpenRouterProvider } from './llm/providers/openrouter.provider.js';
import { EmbeddingRepository } from './repositories/embedding.repository.js';
import {
  EmbeddingDocument,
  EmbeddingSchema,
} from './repositories/embedding.schema.js';

@Module({
  imports: [
    InfraModule,
    MongooseModule.forFeature([
      { name: EmbeddingDocument.name, schema: EmbeddingSchema },
    ]),
  ],
  providers: [
    EmbeddingRepository,
    GeminiProvider,
    OpenRouterProvider,
    OpenAiCompatibleProvider,
    {
      provide: LLM_PRIMARY_PORT,
      inject: [ConfigService, GeminiProvider, OpenRouterProvider],
      useFactory: createPrimaryLlmPort,
    },
    {
      provide: LLM_FALLBACK_PORT,
      inject: [ConfigService, OpenRouterProvider, OpenAiCompatibleProvider],
      useFactory: createFallbackLlmPort,
    },
    LlmRouterService,
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
