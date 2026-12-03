import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { JobQueueService } from './application/job-queue.service.js';
import { SourcesService } from './application/sources.service.js';
import { IngestionRunRepository } from './repositories/ingestion-run/ingestion-run.repository.js';
import {
  IngestionRunDocument,
  IngestionRunSchema,
} from './repositories/ingestion-run/ingestion-run.schema.js';
import { JobRepository } from './repositories/job/job.repository.js';
import { JobDocument, JobSchema } from './repositories/job/job.schema.js';
import { SourceRepository } from './repositories/source/source.repository.js';
import {
  SourceDocument,
  SourceSchema,
} from './repositories/source/source.schema.js';
import { TavilySearchProvider } from './search/providers/tavily.provider.js';
import { createSearchPort } from './search/search.factory.js';
import { SEARCH_PORT } from './search/search.port.js';
import { SourcesAdminController } from './sources-admin.controller.js';
import { SourcesPublicController } from './sources-public.controller.js';

@Module({
  imports: [
    InfraModule,
    AdminModule,
    MongooseModule.forFeature([
      { name: SourceDocument.name, schema: SourceSchema },
      { name: IngestionRunDocument.name, schema: IngestionRunSchema },
      { name: JobDocument.name, schema: JobSchema },
    ]),
  ],
  controllers: [SourcesPublicController, SourcesAdminController],
  providers: [
    TavilySearchProvider,
    {
      provide: SEARCH_PORT,
      inject: [ConfigService, TavilySearchProvider],
      useFactory: createSearchPort,
    },
    SourceRepository,
    IngestionRunRepository,
    JobRepository,
    JobQueueService,
    SourcesService,
  ],
  exports: [SEARCH_PORT, SourcesService, JobQueueService],
})
export class IngestionModule {}
