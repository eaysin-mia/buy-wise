import { Module, type OnModuleInit } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthAccountLinkRegistry } from '#infra/auth/auth-link-registry.js';
import { InfraModule } from '#infra/infra.module.js';
import { AiModule } from '#modules/ai/ai.module.js';
import { AlertsModule } from '#modules/alerts/alerts.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { EvidenceModule } from '#modules/evidence/evidence.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { MatchingModule } from '#modules/matching/matching.module.js';
import { MeModule } from '#modules/me/me.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { ResearchActionService } from './application/research-action.service.js';
import {
  RESEARCH_BACKGROUND_PORT,
  type ResearchBackgroundPort,
} from './application/research-background.port.js';
import { ResearchOrchestratorService } from './application/research-orchestrator.service.js';
import { ResearchService } from './application/research.service.js';
import { ResearchMessageRepository } from './repositories/research-message/research-message.repository.js';
import {
  ResearchMessageDocument,
  ResearchMessageSchema,
} from './repositories/research-message/research-message.schema.js';
import { ResearchReportRepository } from './repositories/research-report/research-report.repository.js';
import {
  ResearchReportDocument,
  ResearchReportSchema,
} from './repositories/research-report/research-report.schema.js';
import { ResearchSessionRepository } from './repositories/research-session/research-session.repository.js';
import {
  ResearchSessionDocument,
  ResearchSessionSchema,
} from './repositories/research-session/research-session.schema.js';
import { ResearchController } from './research.controller.js';
import { ResearchBackgroundAdapter } from './application/research-background.adapter.js';

@Module({
  imports: [
    InfraModule,
    AiModule,
    AlertsModule,
    CatalogModule,
    EvidenceModule,
    IngestionModule,
    ListingsModule,
    MatchingModule,
    MeModule,
    PricesModule,
    MongooseModule.forFeature([
      { name: ResearchSessionDocument.name, schema: ResearchSessionSchema },
      { name: ResearchMessageDocument.name, schema: ResearchMessageSchema },
      { name: ResearchReportDocument.name, schema: ResearchReportSchema },
    ]),
  ],
  controllers: [ResearchController],
  providers: [
    {
      provide: RESEARCH_BACKGROUND_PORT,
      useFactory: (): ResearchBackgroundPort => new ResearchBackgroundAdapter(),
    },
    ResearchSessionRepository,
    ResearchMessageRepository,
    ResearchReportRepository,
    ResearchOrchestratorService,
    ResearchActionService,
    ResearchService,
  ],
  exports: [
    ResearchService,
    ResearchActionService,
    ResearchOrchestratorService,
  ],
})
export class ResearchModule implements OnModuleInit {
  constructor(
    private readonly authLinkRegistry: AuthAccountLinkRegistry,
    private readonly researchService: ResearchService,
  ) {}

  onModuleInit(): void {
    this.authLinkRegistry.register(({ anonymousUserId, newUserId }) =>
      this.researchService.transferAnonymousUserData(
        anonymousUserId,
        newUserId,
      ),
    );
  }
}
