import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { PricesService } from './application/prices.service.js';
import { PricesController } from './prices.controller.js';
import { PriceDailyRepository } from './repositories/price-daily/price-daily.repository.js';
import {
  PriceDailyDocument,
  PriceDailySchema,
} from './repositories/price-daily/price-daily.schema.js';
import { PriceObservationRepository } from './repositories/price-observation/price-observation.repository.js';
import {
  PriceObservationDocument,
  PriceObservationSchema,
} from './repositories/price-observation/price-observation.schema.js';
import { VariantPriceSummaryRepository } from './repositories/variant-price-summary/variant-price-summary.repository.js';
import {
  VariantPriceSummaryDocument,
  VariantPriceSummarySchema,
} from './repositories/variant-price-summary/variant-price-summary.schema.js';

@Module({
  imports: [
    InfraModule,
    CatalogModule,
    MongooseModule.forFeature([
      { name: PriceObservationDocument.name, schema: PriceObservationSchema },
      { name: PriceDailyDocument.name, schema: PriceDailySchema },
      {
        name: VariantPriceSummaryDocument.name,
        schema: VariantPriceSummarySchema,
      },
    ]),
  ],
  controllers: [PricesController],
  providers: [
    PriceObservationRepository,
    PriceDailyRepository,
    VariantPriceSummaryRepository,
    PricesService,
  ],
  exports: [PricesService],
})
export class PricesModule {}
