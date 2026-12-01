import { Module } from '@nestjs/common';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { EvidenceModule } from '#modules/evidence/evidence.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { CompareService } from './application/compare.service.js';
import { CompareController } from './compare.controller.js';

@Module({
  imports: [InfraModule, CatalogModule, EvidenceModule, PricesModule],
  controllers: [CompareController],
  providers: [CompareService],
  exports: [CompareService],
})
export class CompareModule {}
