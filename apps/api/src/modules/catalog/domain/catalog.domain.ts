import { Injectable } from '@nestjs/common';
import type {
  BrandDto,
  BrandListResponseDto,
  CategoryDto,
  CategoryListResponseDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateProductDto,
  CreateProductIdentifierDto,
  CreateProductVariantDto,
  CreateSpecDefinitionDto,
  ListBrandsQueryDto,
  ListCategoriesQueryDto,
  ProductDto,
  ProductIdentifierDto,
  ProductReadResponseDto,
  ProductVariantDto,
  SpecDefinitionDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateSpecDefinitionDto,
} from '@buywise/dtos/catalog';
import { TransactionService } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import {
  BrandSlugImmutableError,
  CatalogEntityNotFoundError,
  CatalogMergeError,
  CategoryNotLeafError,
} from '../catalog.errors.js';
import { BrandRepository } from '../repositories/brand/brand.repository.js';
import { CategoryRepository } from '../repositories/category/category.repository.js';
import { ProductIdentifierRepository } from '../repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '../repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '../repositories/product/product.repository.js';
import { SpecDefinitionRepository } from '../repositories/spec-definition/spec-definition.repository.js';
import {
  buildCanonicalVariantKey,
  buildProductSearchText,
  normalizeIdentifierValue,
  normalizeName,
  resolveIdentifierScopeKey,
} from './catalog.normalizers.js';

@Injectable()
export class CatalogDomain {
  constructor(
    private readonly transactions: TransactionService,
    private readonly auditLogs: AdminAuditLogService,
    private readonly brands: BrandRepository,
    private readonly categories: CategoryRepository,
    private readonly specDefinitions: SpecDefinitionRepository,
    private readonly products: ProductRepository,
    private readonly variants: ProductVariantRepository,
    private readonly identifiers: ProductIdentifierRepository,
  ) {}

  // ── Brands ────────────────────────────────────────────────

  listBrands(query: ListBrandsQueryDto): Promise<BrandListResponseDto> {
    return this.brands.findMany(query);
  }

  async getBrandBySlug(slug: string): Promise<BrandDto> {
    const brand = await this.brands.findBySlug(slug);
    if (!brand) {
      throw new CatalogEntityNotFoundError('Brand', slug);
    }
    return brand;
  }

  createBrand(dto: CreateBrandDto): Promise<BrandDto> {
    return this.brands.create({
      ...dto,
      normalizedName: normalizeName(dto.name),
    });
  }

  async updateBrand(
    id: string,
    dto: UpdateBrandDto,
    actorUserId: string,
  ): Promise<BrandDto> {
    const existing = await this.brands.findById(id);
    if (!existing) {
      throw new CatalogEntityNotFoundError('Brand', id);
    }
    if (dto.slug !== undefined && dto.slug !== existing.slug) {
      throw new BrandSlugImmutableError();
    }

    const { slug: _ignoredSlug, ...rest } = dto;
    const updated = await this.brands.updateById(id, {
      ...rest,
      ...(dto.name !== undefined
        ? { normalizedName: normalizeName(dto.name) }
        : {}),
    });
    if (!updated) {
      throw new CatalogEntityNotFoundError('Brand', id);
    }

    await this.auditLogs.record({
      actorUserId,
      action: 'CATALOG_EDIT',
      targetType: 'BRAND',
      targetId: id,
      summary: `Updated brand ${updated.slug}`,
      before: { name: existing.name, status: existing.status },
      after: { name: updated.name, status: updated.status },
    });

    return updated;
  }

  // ── Categories ────────────────────────────────────────────

  listCategories(
    query: ListCategoriesQueryDto,
  ): Promise<CategoryListResponseDto> {
    return this.categories.findMany(query);
  }

  async getCategoryBySlug(slug: string): Promise<CategoryDto> {
    const category = await this.categories.findBySlug(slug);
    if (!category) {
      throw new CatalogEntityNotFoundError('Category', slug);
    }
    return category;
  }

  createCategory(dto: CreateCategoryDto): Promise<CategoryDto> {
    return this.transactions.withTransaction(async (session) => {
      let ancestorIds: string[] = [];
      let depth = 0;
      let path = dto.slug;

      if (dto.parentId) {
        const parent = await this.categories.findById(dto.parentId, session);
        if (!parent) {
          throw new CatalogEntityNotFoundError('Category', dto.parentId);
        }
        ancestorIds = [...parent.ancestorIds, parent.id];
        depth = parent.depth + 1;
        path = `${parent.path}/${dto.slug}`;
        if (parent.isLeaf) {
          await this.categories.setLeaf(parent.id, false, session);
        }
      }

      return this.categories.create(
        {
          ...dto,
          ancestorIds,
          depth,
          path,
          isLeaf: true,
        },
        session,
      );
    });
  }

  async updateCategory(
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<CategoryDto> {
    const existing = await this.categories.findById(id);
    if (!existing) {
      throw new CatalogEntityNotFoundError('Category', id);
    }

    return this.transactions.withTransaction(async (session) => {
      let hierarchyPatch: {
        ancestorIds?: string[];
        depth?: number;
        path?: string;
      } = {};

      if (dto.parentId && dto.parentId !== existing.parentId) {
        if (dto.parentId === id) {
          throw new CatalogMergeError('Category cannot be its own parent');
        }
        const parent = await this.categories.findById(dto.parentId, session);
        if (!parent) {
          throw new CatalogEntityNotFoundError('Category', dto.parentId);
        }
        if (parent.ancestorIds.includes(id)) {
          throw new CatalogMergeError(
            'Cannot move category under one of its descendants',
          );
        }
        hierarchyPatch = {
          ancestorIds: [...parent.ancestorIds, parent.id],
          depth: parent.depth + 1,
          path: `${parent.path}/${existing.slug}`,
        };
        if (parent.isLeaf) {
          await this.categories.setLeaf(parent.id, false, session);
        }
      }

      const updated = await this.categories.updateById(
        id,
        { ...dto, ...hierarchyPatch },
        session,
      );
      if (!updated) {
        throw new CatalogEntityNotFoundError('Category', id);
      }

      if (
        existing.parentId &&
        dto.parentId &&
        dto.parentId !== existing.parentId
      ) {
        const remaining = await this.categories.countChildren(
          existing.parentId,
          session,
        );
        if (remaining === 0) {
          await this.categories.setLeaf(existing.parentId, true, session);
        }
      }

      return updated;
    });
  }

  // ── SpecDefinitions ───────────────────────────────────────

  async listSpecDefinitions(categoryId: string): Promise<SpecDefinitionDto[]> {
    const category = await this.categories.findById(categoryId);
    if (!category) {
      throw new CatalogEntityNotFoundError('Category', categoryId);
    }
    return this.specDefinitions.findByCategoryWithAncestors(
      category.id,
      category.ancestorIds,
    );
  }

  async createSpecDefinition(
    dto: CreateSpecDefinitionDto,
  ): Promise<SpecDefinitionDto> {
    if (dto.categoryId) {
      const category = await this.categories.findById(dto.categoryId);
      if (!category) {
        throw new CatalogEntityNotFoundError('Category', dto.categoryId);
      }
    }
    return this.specDefinitions.create(dto);
  }

  async updateSpecDefinition(
    id: string,
    dto: UpdateSpecDefinitionDto,
  ): Promise<SpecDefinitionDto> {
    const updated = await this.specDefinitions.updateById(id, dto);
    if (!updated) {
      throw new CatalogEntityNotFoundError('SpecDefinition', id);
    }
    return updated;
  }

  // ── Products & Variants ───────────────────────────────────

  async getProductByIdOrSlug(
    idOrSlug: string,
  ): Promise<ProductReadResponseDto> {
    const product = await this.products.findByIdOrSlug(idOrSlug);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', idOrSlug);
    }

    let current = product;
    let hops = 0;
    while (current.status === 'MERGED' && current.mergedIntoId && hops < 5) {
      const target = await this.products.findById(current.mergedIntoId);
      if (!target) {
        break;
      }
      current = target;
      hops += 1;
    }

    if (current.id !== product.id) {
      return { redirectTo: `/p/${current.slug}` };
    }
    return product;
  }

  async listProductVariants(productId: string): Promise<ProductVariantDto[]> {
    const product = await this.products.findById(productId);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productId);
    }
    return this.variants.findByProduct(productId);
  }

  async claimProductRefreshLease(
    productIdOrSlug: string,
    lockDurationMs = 15 * 60 * 1000,
  ): Promise<{ acquired: boolean; product: ProductDto }> {
    const result = await this.products.claimRefreshLease(
      productIdOrSlug,
      lockDurationMs,
    );
    if (!result) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }
    return result;
  }

  async releaseProductRefreshState(
    productId: string,
    state: 'IDLE' | 'FAILED',
    lastError?: string,
  ): Promise<void> {
    await this.products.releaseRefreshState(productId, state, lastError);
  }

  createProduct(dto: CreateProductDto): Promise<ProductDto> {
    return this.transactions.withTransaction(async (session) => {
      const brand = await this.brands.findById(dto.brandId, session);
      if (!brand || brand.status !== 'ACTIVE') {
        throw new CatalogEntityNotFoundError('Brand', dto.brandId);
      }
      const category = await this.categories.findById(dto.categoryId, session);
      if (!category || category.status !== 'ACTIVE') {
        throw new CatalogEntityNotFoundError('Category', dto.categoryId);
      }
      if (!category.isLeaf) {
        throw new CategoryNotLeafError(category.id);
      }

      const productId = this.products.nextId();
      const defaultVariantId = this.products.nextId();

      await this.variants.create(
        {
          id: defaultVariantId,
          productId,
          variantKey: 'default',
          label: 'Default',
          options: [],
          isDefault: true,
          isBundle: false,
          images: [],
          status: dto.status,
        },
        session,
      );

      return this.products.create(
        {
          ...dto,
          id: productId,
          normalizedName: normalizeName(dto.name),
          searchText: buildProductSearchText({
            brandName: brand.name,
            name: dto.name,
            modelNumber: dto.modelNumber,
            aliases: dto.aliases,
          }),
          defaultVariantId,
          variantCount: 1,
        },
        session,
      );
    });
  }

  async updateProduct(id: string, dto: UpdateProductDto): Promise<ProductDto> {
    const existing = await this.products.findById(id);
    if (!existing) {
      throw new CatalogEntityNotFoundError('Product', id);
    }

    if (dto.categoryId) {
      const category = await this.categories.findById(dto.categoryId);
      if (!category || category.status !== 'ACTIVE') {
        throw new CatalogEntityNotFoundError('Category', dto.categoryId);
      }
      if (!category.isLeaf) {
        throw new CategoryNotLeafError(category.id);
      }
    }

    const brand = await this.brands.findById(dto.brandId ?? existing.brandId);
    if (!brand) {
      throw new CatalogEntityNotFoundError(
        'Brand',
        dto.brandId ?? existing.brandId,
      );
    }

    const updated = await this.products.updateById(id, {
      ...dto,
      ...(dto.name !== undefined
        ? { normalizedName: normalizeName(dto.name) }
        : {}),
      searchText: buildProductSearchText({
        brandName: brand.name,
        name: dto.name ?? existing.name,
        modelNumber: dto.modelNumber ?? existing.modelNumber,
        aliases: dto.aliases ?? existing.aliases,
      }),
    });
    if (!updated) {
      throw new CatalogEntityNotFoundError('Product', id);
    }
    return updated;
  }

  createProductVariant(
    productId: string,
    dto: CreateProductVariantDto,
  ): Promise<ProductVariantDto> {
    return this.transactions.withTransaction(async (session) => {
      const product = await this.products.findById(productId, session);
      if (!product) {
        throw new CatalogEntityNotFoundError('Product', productId);
      }

      if (dto.isDefault) {
        await this.variants.unsetDefaultForProduct(productId, session);
      }

      const variantKey = buildCanonicalVariantKey(dto.options);
      const created = await this.variants.create(
        {
          ...dto,
          productId,
          variantKey,
        },
        session,
      );

      if (dto.isDefault) {
        await this.products.updateById(
          productId,
          { defaultVariantId: created.id },
          session,
        );
      }
      await this.products.incrementVariantCount(productId, 1, session);
      return created;
    });
  }

  async updateProductVariant(
    variantId: string,
    dto: UpdateProductVariantDto,
  ): Promise<ProductVariantDto> {
    const updated = await this.variants.updateById(variantId, dto);
    if (!updated) {
      throw new CatalogEntityNotFoundError('ProductVariant', variantId);
    }
    return updated;
  }

  // ── Identifiers ───────────────────────────────────────────

  async addProductIdentifier(
    productId: string,
    dto: CreateProductIdentifierDto,
  ): Promise<ProductIdentifierDto> {
    const product = await this.products.findById(productId);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productId);
    }

    if (dto.variantId) {
      const variant = await this.variants.findById(dto.variantId);
      if (!variant || variant.productId !== productId) {
        throw new CatalogEntityNotFoundError('ProductVariant', dto.variantId);
      }
    }

    const normalizedValue = normalizeIdentifierValue(dto.type, dto.value);
    const scopeKey = resolveIdentifierScopeKey(
      dto.type,
      product.brandId,
      dto.sourceId,
    );

    const existing = await this.identifiers.findByScopedValue(
      dto.type,
      normalizedValue,
      scopeKey,
    );
    if (
      existing &&
      existing.productId === productId &&
      existing.variantId === dto.variantId
    ) {
      return existing;
    }

    return this.identifiers.create({
      ...dto,
      value: normalizedValue,
      productId,
      scopeKey,
    });
  }

  async removeProductIdentifier(
    productId: string,
    identifierId: string,
  ): Promise<void> {
    const deleted = await this.identifiers.deleteByIdAndProduct(
      identifierId,
      productId,
    );
    if (!deleted) {
      throw new CatalogEntityNotFoundError('ProductIdentifier', identifierId);
    }
  }

  // ── Merges ────────────────────────────────────────────────

  mergeProducts(
    sourceId: string,
    intoId: string,
    actorUserId: string,
  ): Promise<ProductDto> {
    if (sourceId === intoId) {
      throw new CatalogMergeError('Cannot merge a product into itself');
    }

    return this.transactions.withTransaction(async (session) => {
      const source = await this.products.findById(sourceId, session);
      if (!source) {
        throw new CatalogEntityNotFoundError('Product', sourceId);
      }
      const target = await this.products.findById(intoId, session);
      if (!target) {
        throw new CatalogEntityNotFoundError('Product', intoId);
      }
      if (source.status === 'MERGED' || target.status === 'MERGED') {
        throw new CatalogMergeError(
          'Source and target products must not already be merged',
        );
      }

      const [sourceVariants, targetVariants] = await Promise.all([
        this.variants.findByProduct(sourceId, session),
        this.variants.findByProduct(intoId, session),
      ]);
      const targetByKey = new Map(
        targetVariants.map((v) => [v.variantKey, v.id]),
      );

      let variantsMoved = 0;
      let variantsMerged = 0;
      for (const sv of sourceVariants) {
        const collidingTargetId = targetByKey.get(sv.variantKey);
        if (collidingTargetId) {
          await this.identifiers.repointVariant(
            sv.id,
            collidingTargetId,
            session,
          );
          await this.variants.setMerged(sv.id, collidingTargetId, session);
          variantsMerged += 1;
        } else {
          await this.variants.repointSingleToProduct(sv.id, intoId, session);
          variantsMoved += 1;
        }
      }

      const identifiersMoved = await this.identifiers.repointProduct(
        sourceId,
        intoId,
        session,
      );
      if (variantsMoved > 0) {
        await this.products.incrementVariantCount(
          intoId,
          variantsMoved,
          session,
        );
      }

      await this.products.setMerged(sourceId, intoId, session);

      await this.auditLogs.record(
        {
          actorUserId,
          action: 'PRODUCT_MERGE',
          targetType: 'PRODUCT',
          targetId: intoId,
          summary: `Merged product ${source.slug} into ${target.slug}`,
          before: { sourceId, sourceSlug: source.slug },
          after: {
            intoId,
            targetSlug: target.slug,
            variantsMoved,
            variantsMerged,
            identifiersMoved,
          },
        },
        session,
      );

      return target;
    });
  }

  mergeVariants(
    sourceId: string,
    intoId: string,
    actorUserId: string,
  ): Promise<ProductVariantDto> {
    if (sourceId === intoId) {
      throw new CatalogMergeError('Cannot merge a variant into itself');
    }

    return this.transactions.withTransaction(async (session) => {
      const source = await this.variants.findById(sourceId, session);
      if (!source) {
        throw new CatalogEntityNotFoundError('ProductVariant', sourceId);
      }
      const target = await this.variants.findById(intoId, session);
      if (!target) {
        throw new CatalogEntityNotFoundError('ProductVariant', intoId);
      }
      if (source.productId !== target.productId) {
        throw new CatalogMergeError(
          'Cannot merge variants belonging to different products',
        );
      }
      if (source.status === 'MERGED' || target.status === 'MERGED') {
        throw new CatalogMergeError(
          'Source and target variants must not already be merged',
        );
      }

      const identifiersMoved = await this.identifiers.repointVariant(
        sourceId,
        intoId,
        session,
      );
      await this.variants.setMerged(sourceId, intoId, session);
      await this.products.incrementVariantCount(source.productId, -1, session);

      await this.auditLogs.record(
        {
          actorUserId,
          action: 'VARIANT_MERGE',
          targetType: 'VARIANT',
          targetId: intoId,
          summary: `Merged variant ${source.variantKey} into ${target.variantKey}`,
          before: { sourceId, variantKey: source.variantKey },
          after: {
            intoId,
            variantKey: target.variantKey,
            identifiersMoved,
          },
        },
        session,
      );

      return target;
    });
  }
}
