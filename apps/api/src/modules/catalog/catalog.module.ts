import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { InfraModule } from '#infra/infra.module.js';
import { AdminModule } from '#modules/admin/admin.module.js';
import { CatalogController } from './catalog.controller.js';
import { CatalogDomain } from './domain/catalog.domain.js';
import { BrandRepository } from './repositories/brand/brand.repository.js';
import {
  BrandDocument,
  BrandSchema,
} from './repositories/brand/brand.schema.js';
import { CategoryRepository } from './repositories/category/category.repository.js';
import {
  CategoryDocument,
  CategorySchema,
} from './repositories/category/category.schema.js';
import { ProductIdentifierRepository } from './repositories/product-identifier/product-identifier.repository.js';
import {
  ProductIdentifierDocument,
  ProductIdentifierSchema,
} from './repositories/product-identifier/product-identifier.schema.js';
import { ProductVariantRepository } from './repositories/product-variant/product-variant.repository.js';
import {
  ProductVariantDocument,
  ProductVariantSchema,
} from './repositories/product-variant/product-variant.schema.js';
import { ProductRepository } from './repositories/product/product.repository.js';
import {
  ProductDocument,
  ProductSchema,
} from './repositories/product/product.schema.js';
import { SpecDefinitionRepository } from './repositories/spec-definition/spec-definition.repository.js';
import {
  SpecDefinitionDocument,
  SpecDefinitionSchema,
} from './repositories/spec-definition/spec-definition.schema.js';

@Module({
  imports: [
    InfraModule,
    AdminModule,
    MongooseModule.forFeature([
      { name: BrandDocument.name, schema: BrandSchema },
      { name: CategoryDocument.name, schema: CategorySchema },
      { name: SpecDefinitionDocument.name, schema: SpecDefinitionSchema },
      { name: ProductDocument.name, schema: ProductSchema },
      { name: ProductVariantDocument.name, schema: ProductVariantSchema },
      { name: ProductIdentifierDocument.name, schema: ProductIdentifierSchema },
    ]),
  ],
  controllers: [CatalogController],
  providers: [
    BrandRepository,
    CategoryRepository,
    SpecDefinitionRepository,
    ProductRepository,
    ProductVariantRepository,
    ProductIdentifierRepository,
    CatalogDomain,
  ],
  exports: [
    CatalogDomain,
    BrandRepository,
    CategoryRepository,
    ProductRepository,
    ProductVariantRepository,
    ProductIdentifierRepository,
  ],
})
export class CatalogModule {}
