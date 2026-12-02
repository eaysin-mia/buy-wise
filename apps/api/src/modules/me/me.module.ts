import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { CatalogModule } from '#modules/catalog/catalog.module.js';
import { PricesModule } from '#modules/prices/prices.module.js';
import { MeService } from './application/me.service.js';
import { MeController } from './me.controller.js';
import { MeRepository } from './repositories/me.repository.js';
import {
  SavedProduct,
  SavedProductSchema,
} from './repositories/saved-product.schema.js';
import {
  UserPreference,
  UserPreferenceSchema,
} from './repositories/user-preference.schema.js';

@Module({
  imports: [
    InfraModule,
    CatalogModule,
    PricesModule,
    MongooseModule.forFeature([
      { name: UserPreference.name, schema: UserPreferenceSchema },
      { name: SavedProduct.name, schema: SavedProductSchema },
    ]),
  ],
  controllers: [MeController],
  providers: [MeRepository, MeService],
  exports: [MeService],
})
export class MeModule {}
