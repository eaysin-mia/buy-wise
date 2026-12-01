import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { IngestionModule } from '#modules/ingestion/ingestion.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { ListingsDomain } from './domain/listings.domain.js';
import { ListingsController } from './listings.controller.js';
import { ListingRepository } from './repositories/listing/listing.repository.js';
import {
  ListingDocument,
  ListingSchema,
} from './repositories/listing/listing.schema.js';
import { SellerRepository } from './repositories/seller/seller.repository.js';
import {
  SellerDocument,
  SellerSchema,
} from './repositories/seller/seller.schema.js';

@Module({
  imports: [
    InfraModule,
    AdminModule,
    CatalogModule,
    IngestionModule,
    PricesModule,
    MongooseModule.forFeature([
      { name: SellerDocument.name, schema: SellerSchema },
      { name: ListingDocument.name, schema: ListingSchema },
    ]),
  ],
  controllers: [ListingsController],
  providers: [SellerRepository, ListingRepository, ListingsDomain],
  exports: [SellerRepository, ListingRepository, ListingsDomain],
})
export class ListingsModule {}
