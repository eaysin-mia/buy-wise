import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ObjectIdStringSchema, SlugSchema } from '@buywise/dtos';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import {
  type BrandDto,
  type BrandListResponseDto,
  type CategoryDto,
  type CategoryListResponseDto,
  type CreateBrandDto,
  CreateBrandSchema,
  type CreateCategoryDto,
  CreateCategorySchema,
  type CreateProductDto,
  type CreateProductIdentifierDto,
  CreateProductIdentifierSchema,
  CreateProductSchema,
  type CreateProductVariantDto,
  CreateProductVariantSchema,
  type CreateSpecDefinitionDto,
  CreateSpecDefinitionSchema,
  type DeleteProductIdentifierDto,
  DeleteProductIdentifierSchema,
  type ListBrandsQueryDto,
  ListBrandsQuerySchema,
  type ListCategoriesQueryDto,
  ListCategoriesQuerySchema,
  type ListSpecDefinitionsQueryDto,
  ListSpecDefinitionsQuerySchema,
  type MergeEntityDto,
  MergeEntitySchema,
  type ProductDto,
  type ProductIdentifierDto,
  type ProductReadResponseDto,
  type ProductVariantDto,
  type SearchProductsQueryDto,
  SearchProductsQuerySchema,
  type SearchProductsResponseDto,
  type SpecDefinitionDto,
  type UpdateBrandDto,
  UpdateBrandSchema,
  type UpdateCategoryDto,
  UpdateCategorySchema,
  type UpdateProductDto,
  UpdateProductSchema,
  type UpdateProductVariantDto,
  UpdateProductVariantSchema,
  type UpdateSpecDefinitionDto,
  UpdateSpecDefinitionSchema,
} from '@buywise/dtos/catalog';
import { z } from 'zod';
import { OptionalAuth, Roles, Session } from '#infra/auth/auth.decorators.js';
import { CatalogService } from './application/catalog.service.js';
import { MergeCatalogUseCase } from './application/merge-catalog.use-case.js';

const IdOrSlugSchema = z.union([ObjectIdStringSchema, SlugSchema]);

@Controller('v1')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly mergeCatalog: MergeCatalogUseCase,
  ) {}

  // ── Public / OptionalAuth Read Endpoints (API_SPEC.md §3–4) ─
  @Get('search')
  @OptionalAuth()
  searchProducts(
    @Query({ schema: SearchProductsQuerySchema }) query: SearchProductsQueryDto,
  ): Promise<SearchProductsResponseDto> {
    return this.catalog.searchCatalog(query);
  }

  @Get('brands')
  @OptionalAuth()
  listBrands(
    @Query({ schema: ListBrandsQuerySchema }) query: ListBrandsQueryDto,
  ): Promise<BrandListResponseDto> {
    return this.catalog.listBrands(query);
  }

  @Get('brands/:slug')
  @OptionalAuth()
  getBrand(
    @Param('slug', { schema: SlugSchema }) slug: string,
  ): Promise<BrandDto> {
    return this.catalog.getBrandBySlug(slug);
  }

  @Get('categories')
  @OptionalAuth()
  listCategories(
    @Query({ schema: ListCategoriesQuerySchema }) query: ListCategoriesQueryDto,
  ): Promise<CategoryListResponseDto> {
    return this.catalog.listCategories(query);
  }

  @Get('categories/:slug')
  @OptionalAuth()
  getCategory(
    @Param('slug', { schema: SlugSchema }) slug: string,
  ): Promise<CategoryDto> {
    return this.catalog.getCategoryBySlug(slug);
  }

  @Get('spec-definitions')
  @OptionalAuth()
  listSpecDefinitions(
    @Query({ schema: ListSpecDefinitionsQuerySchema })
    query: ListSpecDefinitionsQueryDto,
  ): Promise<SpecDefinitionDto[]> {
    return this.catalog.listSpecDefinitions(query.categoryId);
  }

  @Get('products/:idOrSlug')
  @OptionalAuth()
  getProduct(
    @Param('idOrSlug', { schema: IdOrSlugSchema }) idOrSlug: string,
  ): Promise<ProductReadResponseDto> {
    return this.catalog.getProductByIdOrSlug(idOrSlug);
  }

  @Get('products/:id/variants')
  @OptionalAuth()
  listProductVariants(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
  ): Promise<ProductVariantDto[]> {
    return this.catalog.listProductVariants(id);
  }

  // ── Admin / Editor Endpoints (API_SPEC.md §8) ───────────────

  @Post('admin/brands')
  @Roles('editor')
  createBrand(
    @Body({ schema: CreateBrandSchema }) body: CreateBrandDto,
  ): Promise<BrandDto> {
    return this.catalog.createBrand(body);
  }

  @Patch('admin/brands/:id')
  @Roles('editor')
  updateBrand(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateBrandSchema }) body: UpdateBrandDto,
    @Session() session: AuthSessionDto,
  ): Promise<BrandDto> {
    return this.catalog.updateBrand(id, body, session.user.id);
  }

  @Post('admin/categories')
  @Roles('editor')
  createCategory(
    @Body({ schema: CreateCategorySchema }) body: CreateCategoryDto,
  ): Promise<CategoryDto> {
    return this.catalog.createCategory(body);
  }

  @Patch('admin/categories/:id')
  @Roles('editor')
  updateCategory(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateCategorySchema }) body: UpdateCategoryDto,
  ): Promise<CategoryDto> {
    return this.catalog.updateCategory(id, body);
  }

  @Post('admin/spec-definitions')
  @Roles('editor')
  createSpecDefinition(
    @Body({ schema: CreateSpecDefinitionSchema }) body: CreateSpecDefinitionDto,
  ): Promise<SpecDefinitionDto> {
    return this.catalog.createSpecDefinition(body);
  }

  @Patch('admin/spec-definitions/:id')
  @Roles('editor')
  updateSpecDefinition(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateSpecDefinitionSchema }) body: UpdateSpecDefinitionDto,
  ): Promise<SpecDefinitionDto> {
    return this.catalog.updateSpecDefinition(id, body);
  }

  @Post('admin/products')
  @Roles('editor')
  createProduct(
    @Body({ schema: CreateProductSchema }) body: CreateProductDto,
  ): Promise<ProductDto> {
    return this.catalog.createProduct(body);
  }

  @Patch('admin/products/:id')
  @Roles('editor')
  updateProduct(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateProductSchema }) body: UpdateProductDto,
  ): Promise<ProductDto> {
    return this.catalog.updateProduct(id, body);
  }

  @Post('admin/products/:id/merge')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  mergeProducts(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: MergeEntitySchema }) body: MergeEntityDto,
    @Session() session: AuthSessionDto,
  ): Promise<ProductDto> {
    return this.mergeCatalog.mergeProducts(id, body.intoId, session.user.id);
  }

  @Post('admin/products/:id/variants')
  @Roles('editor')
  createProductVariant(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: CreateProductVariantSchema }) body: CreateProductVariantDto,
  ): Promise<ProductVariantDto> {
    return this.catalog.createProductVariant(id, body);
  }

  @Patch('admin/variants/:id')
  @Roles('editor')
  updateProductVariant(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: UpdateProductVariantSchema }) body: UpdateProductVariantDto,
  ): Promise<ProductVariantDto> {
    return this.catalog.updateProductVariant(id, body);
  }

  @Post('admin/variants/:id/merge')
  @Roles('editor')
  @HttpCode(HttpStatus.OK)
  mergeVariants(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: MergeEntitySchema }) body: MergeEntityDto,
    @Session() session: AuthSessionDto,
  ): Promise<ProductVariantDto> {
    return this.mergeCatalog.mergeVariants(id, body.intoId, session.user.id);
  }

  @Post('admin/products/:id/identifiers')
  @Roles('editor')
  addProductIdentifier(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: CreateProductIdentifierSchema })
    body: CreateProductIdentifierDto,
  ): Promise<ProductIdentifierDto> {
    return this.catalog.addProductIdentifier(id, body);
  }

  @Delete('admin/products/:id/identifiers')
  @Roles('editor')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeProductIdentifier(
    @Param('id', { schema: ObjectIdStringSchema }) id: string,
    @Body({ schema: DeleteProductIdentifierSchema })
    body: DeleteProductIdentifierDto,
  ): Promise<void> {
    return this.catalog.removeProductIdentifier(id, body.identifierId);
  }
}
