import { Module } from '@nestjs/common';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { EvidenceModule } from '#modules/evidence/evidence.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { MatchingDomain } from './domain/matching.domain.js';
import { ProductResolveController } from './product-resolve.controller.js';

@Module({
  imports: [
    InfraModule,
    AdminModule,
    CatalogModule,
    IngestionModule,
    ListingsModule,
    PricesModule,
    EvidenceModule,
  ],
  controllers: [ProductResolveController],
  providers: [MatchingDomain],
  exports: [MatchingDomain],
})
export class MatchingModule {}
