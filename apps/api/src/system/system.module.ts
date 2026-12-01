import { Module } from '@nestjs/common';
import { InfraModule } from '#infra/infra.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { MatchingModule } from '#modules/matching/matching.module.js';
import { ResearchModule } from '#modules/research/research.module.js';
import { HealthController } from './health.controller.js';
import { InternalJobsController } from './internal-jobs.controller.js';

@Module({
  imports: [
    InfraModule,
    IngestionModule,
    ListingsModule,
    MatchingModule,
    ResearchModule,
  ],
  controllers: [HealthController, InternalJobsController],
})
export class SystemModule {}
