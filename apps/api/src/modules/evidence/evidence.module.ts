import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { EvidenceDomain } from './domain/evidence.domain.js';
import { EvidenceController } from './evidence.controller.js';
import { EvidenceRepository } from './repositories/evidence/evidence.repository.js';
import {
  EvidenceDocument,
  EvidenceSchema,
} from './repositories/evidence/evidence.schema.js';

@Module({
  imports: [
    InfraModule,
    AdminModule,
    CatalogModule,
    MongooseModule.forFeature([
      { name: EvidenceDocument.name, schema: EvidenceSchema },
    ]),
  ],
  controllers: [EvidenceController],
  providers: [EvidenceRepository, EvidenceDomain],
  exports: [EvidenceRepository, EvidenceDomain],
})
export class EvidenceModule {}
