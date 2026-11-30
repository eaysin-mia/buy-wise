import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiDomain } from './domain/ai.domain.js';
import { EvidenceGateService } from './domain/evidence-gate.service.js';
import { GeminiProvider } from './providers/gemini.provider.js';
import { LlmRouterService } from './providers/llm-router.service.js';
import { OpenAiCompatibleProvider } from './providers/openai-compatible.provider.js';
import { EmbeddingRepository } from './repositories/embedding.repository.js';
import {
  EmbeddingDocument,
  EmbeddingSchema,
} from './repositories/embedding.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: EmbeddingDocument.name, schema: EmbeddingSchema },
    ]),
  ],
  providers: [
    EmbeddingRepository,
    GeminiProvider,
    OpenAiCompatibleProvider,
    LlmRouterService,
    EvidenceGateService,
    AiDomain,
  ],
  exports: [AiDomain, EvidenceGateService],
})
export class AiModule {}
