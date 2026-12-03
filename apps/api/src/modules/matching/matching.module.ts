import { Module } from '@nestjs/common';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { EvidenceModule } from '#modules/evidence/evidence.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { ListingsModule } from '#modules/listings/listings.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { EntityMatchingService } from './application/entity-matching.service.js';
import { IngestUrlUseCase } from './application/ingest-url.use-case.js';
import { RefreshProductUseCase } from './application/refresh-product.use-case.js';
import { ResolveProductUseCase } from './application/resolve-product.use-case.js';
import { ProductResolveController } from './product-resolve.controller.js';

@Module({
  imports: [
    InfraModule,
    CatalogModule,
    IngestionModule,
    ListingsModule,
    PricesModule,
    EvidenceModule,
  ],
  controllers: [ProductResolveController],
  providers: [
    EntityMatchingService,
    IngestUrlUseCase,
    ResolveProductUseCase,
    RefreshProductUseCase,
  ],
  exports: [
    EntityMatchingService,
    IngestUrlUseCase,
    ResolveProductUseCase,
    RefreshProductUseCase,
  ],
})
export class MatchingModule {}
