import { Injectable } from '@nestjs/common';
import type { IdentifierType } from '@buywise/dtos';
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
  ResolvedSpecDto,
  SearchProductsQueryDto,
  SearchProductsResponseDto,
  SpecDefinitionDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
  UpdateSpecDefinitionDto,
} from '@buywise/dtos/catalog';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import {
  BrandSlugConflictError,
  BrandSlugImmutableError,
  CatalogEntityNotFoundError,
  CatalogMergeError,
  CategoryNotLeafError,
  CategorySlugConflictError,
  IdentifierConflictError,
  ProductSlugConflictError,
} from '../domain/catalog.errors.js';
import {
  buildCanonicalVariantKey,
  buildProductSearchText,
  inferLaunchCategory,
  normalizeIdentifierValue,
  normalizeName,
  resolveIdentifierScopeKey,
  slugifyCatalogName,
} from '../domain/catalog.normalizers.js';
import { BrandRepository } from '../repositories/brand/brand.repository.js';
import { CategoryRepository } from '../repositories/category/category.repository.js';
import { ProductIdentifierRepository } from '../repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '../repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '../repositories/product/product.repository.js';
import { SpecDefinitionRepository } from '../repositories/spec-definition/spec-definition.repository.js';

export interface AutoCatalogProductInput {
  title: string;
  brandName: string;
  modelNumber?: string;
  imageUrls?: string[];
  officialUrl?: string;
  attributes?: Record<string, string>;
  identifiers?: Array<{ type: IdentifierType; value: string }>;
  sourceId?: string;
}

export interface AutoCatalogProductResult {
  product: ProductDto;
  variantId: string;
  created: boolean;
}

@Injectable()
export class CatalogService {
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

  findBrandBySlug(slug: string): Promise<BrandDto | null> {
    return this.brands.findBySlug(slug);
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

  findCategoryBySlug(slug: string): Promise<CategoryDto | null> {
    return this.categories.findBySlug(slug);
  }

  async getCategoryBySlug(slug: string): Promise<CategoryDto> {
    const category = await this.categories.findBySlug(slug);
    if (!category) {
      throw new CatalogEntityNotFoundError('Category', slug);
    }
    return category;
  }

  createCategory(dto: CreateCategoryDto): Promise<CategoryDto> {
    return this.transactions.withTransaction(async (tx) => {
      let ancestorIds: string[] = [];
      let depth = 0;
      let path = dto.slug;

      if (dto.parentId) {
        const parent = await this.categories.findById(dto.parentId, tx);
        if (!parent) {
          throw new CatalogEntityNotFoundError('Category', dto.parentId);
        }
        ancestorIds = [...parent.ancestorIds, parent.id];
        depth = parent.depth + 1;
        path = `${parent.path}/${dto.slug}`;
        if (parent.isLeaf) {
          await this.categories.setLeaf(parent.id, false, tx);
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
        tx,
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

    return this.transactions.withTransaction(async (tx) => {
      let hierarchyPatch: {
        ancestorIds?: string[];
        depth?: number;
        path?: string;
      } = {};

      if (dto.parentId && dto.parentId !== existing.parentId) {
        if (dto.parentId === id) {
          throw new CatalogMergeError('Category cannot be its own parent');
        }
        const parent = await this.categories.findById(dto.parentId, tx);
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
          await this.categories.setLeaf(parent.id, false, tx);
        }
      }

      const updated = await this.categories.updateById(
        id,
        { ...dto, ...hierarchyPatch },
        tx,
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
          tx,
        );
        if (remaining === 0) {
          await this.categories.setLeaf(existing.parentId, true, tx);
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

  // ── Products, Variants & Identifiers ──────────────────────

  findProductById(
    id: string,
    tx?: TransactionContext,
  ): Promise<ProductDto | null> {
    return this.products.findById(id, tx);
  }

  findProductByIdOrSlug(
    idOrSlug: string,
    tx?: TransactionContext,
  ): Promise<ProductDto | null> {
    return this.products.findByIdOrSlug(idOrSlug, tx);
  }

  async getProductEntity(
    idOrSlug: string,
    tx?: TransactionContext,
  ): Promise<ProductDto> {
    const product = await this.products.findByIdOrSlug(idOrSlug, tx);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', idOrSlug);
    }
    return product;
  }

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

  findVariantById(
    variantId: string,
    tx?: TransactionContext,
  ): Promise<ProductVariantDto | null> {
    return this.variants.findById(variantId, tx);
  }

  findVariantsByProduct(
    productId: string,
    tx?: TransactionContext,
  ): Promise<ProductVariantDto[]> {
    return this.variants.findByProduct(productId, tx);
  }

  async listProductVariants(productId: string): Promise<ProductVariantDto[]> {
    const product = await this.products.findById(productId);
    if (!product) {
      throw new CatalogEntityNotFoundError('Product', productId);
    }
    return this.variants.findByProduct(productId);
  }

  searchActiveProducts(query: string, limit = 10): Promise<ProductDto[]> {
    return this.products.searchActiveCandidates(query, limit);
  }

  findBrandById(id: string): Promise<BrandDto | null> {
    return this.brands.findById(id);
  }

  findCategoryById(id: string): Promise<CategoryDto | null> {
    return this.categories.findById(id);
  }

  async searchCatalog(
    query: SearchProductsQueryDto,
  ): Promise<SearchProductsResponseDto> {
    let categoryId: string | undefined;
    if (query.category) {
      const category =
        (await this.categories.findById(query.category)) ??
        (await this.categories.findBySlug(query.category));
      if (!category) {
        return { items: [], nextCursor: null, brands: [], categories: [] };
      }
      categoryId = category.id;
    }

    let brandId: string | undefined;
    if (query.brand) {
      const brand =
        (await this.brands.findById(query.brand)) ??
        (await this.brands.findBySlug(query.brand));
      if (!brand) {
        return { items: [], nextCursor: null, brands: [], categories: [] };
      }
      brandId = brand.id;
    }

    const page = await this.products.searchCatalog({
      q: query.q,
      categoryId,
      brandId,
      limit: query.limit,
      cursor: query.cursor,
    });

    const uniqueBrandIds = [...new Set(page.items.map((p) => p.brandId))];
    const uniqueCategoryIds = [...new Set(page.items.map((p) => p.categoryId))];

    const [brandResults, categoryResults] = await Promise.all([
      Promise.all(uniqueBrandIds.map((id) => this.brands.findById(id))),
      Promise.all(uniqueCategoryIds.map((id) => this.categories.findById(id))),
    ]);

    return {
      items: page.items,
      nextCursor: page.nextCursor,
      brands: brandResults.filter((b): b is BrandDto => b !== null),
      categories: categoryResults.filter((c): c is CategoryDto => c !== null),
    };
  }

  findIdentifierByScopedValue(
    type: IdentifierType,
    normalizedValue: string,
    scopeKey: string,
    tx?: TransactionContext,
  ): Promise<ProductIdentifierDto | null> {
    return this.identifiers.findByScopedValue(
      type,
      normalizedValue,
      scopeKey,
      tx,
    );
  }

  updateProductResolvedSpecs(
    id: string,
    specs: ResolvedSpecDto[],
    tx?: TransactionContext,
  ): Promise<ProductDto | null> {
    return this.products.updateResolvedSpecs(id, specs, tx);
  }

  updateVariantResolvedSpecs(
    id: string,
    specOverrides: ResolvedSpecDto[],
    tx?: TransactionContext,
  ): Promise<ProductVariantDto | null> {
    return this.variants.updateResolvedSpecs(id, specOverrides, tx);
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
    return this.transactions.withTransaction(async (tx) => {
      const brand = await this.brands.findById(dto.brandId, tx);
      if (!brand || brand.status !== 'ACTIVE') {
        throw new CatalogEntityNotFoundError('Brand', dto.brandId);
      }
      const category = await this.categories.findById(dto.categoryId, tx);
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
        tx,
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
        tx,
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
    return this.transactions.withTransaction(async (tx) => {
      const product = await this.products.findById(productId, tx);
      if (!product) {
        throw new CatalogEntityNotFoundError('Product', productId);
      }

      if (dto.isDefault) {
        await this.variants.unsetDefaultForProduct(productId, tx);
      }

      const variantKey = buildCanonicalVariantKey(dto.options);
      const created = await this.variants.create(
        {
          ...dto,
          productId,
          variantKey,
        },
        tx,
      );

      if (dto.isDefault) {
        await this.products.updateById(
          productId,
          { defaultVariantId: created.id },
          tx,
        );
      }
      await this.products.incrementVariantCount(productId, 1, tx);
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

  /**
   * Idempotently resolves or creates an ACTIVE canonical product + default variant
   * from a high-confidence retailer offer discovered during URL ingestion.
   */
  async ensureAutoCatalogProduct(
    input: AutoCatalogProductInput,
  ): Promise<AutoCatalogProductResult | null> {
    const productName = input.title.trim().slice(0, 200);
    const productSlug = slugifyCatalogName(productName);
    if (!productName || !productSlug) {
      return null;
    }

    const brand = await this.resolveOrCreateBrandForAutoCatalog(
      input.brandName,
    );
    if (!brand) {
      return null;
    }

    const existing = await this.findExistingActiveProduct(
      productSlug,
      productName,
      brand.id,
      input.modelNumber,
    );
    if (existing?.defaultVariantId) {
      return {
        product: existing,
        variantId: existing.defaultVariantId,
        created: false,
      };
    }

    const category = await this.resolveOrCreateLeafCategoryForAutoCatalog(
      productName,
      input.attributes,
    );
    if (!category) {
      return null;
    }

    const images = (input.imageUrls ?? [])
      .filter((url) => /^https?:\/\//i.test(url.trim()))
      .slice(0, 12)
      .map((url, idx) => ({
        url: url.trim(),
        isPrimary: idx === 0,
        rights: 'LINK_ONLY' as const,
      }));

    let product: ProductDto;
    try {
      product = await this.createProduct({
        brandId: brand.id,
        categoryId: category.id,
        name: productName,
        slug: productSlug,
        aliases: [],
        modelNumber: input.modelNumber?.trim().slice(0, 80) || undefined,
        officialUrl: input.officialUrl,
        images,
        lifecycle: { stage: 'CURRENT' },
        origin: 'PIPELINE',
        status: 'ACTIVE',
      });
    } catch (error) {
      if (error instanceof ProductSlugConflictError) {
        const conflicted = await this.products.findByIdOrSlug(productSlug);
        if (
          conflicted &&
          conflicted.status === 'ACTIVE' &&
          conflicted.defaultVariantId
        ) {
          return {
            product: conflicted,
            variantId: conflicted.defaultVariantId,
            created: false,
          };
        }
      }
      throw error;
    }

    if (!product.defaultVariantId) {
      return null;
    }

    await this.attachAutoCatalogIdentifiers(
      product.id,
      product.defaultVariantId,
      input,
    );

    return {
      product,
      variantId: product.defaultVariantId,
      created: true,
    };
  }

  private async resolveOrCreateBrandForAutoCatalog(
    rawBrandName: string,
  ): Promise<BrandDto | null> {
    const brandName = rawBrandName.trim().slice(0, 120);
    const brandSlug = slugifyCatalogName(brandName);
    if (!brandName || !brandSlug) {
      return null;
    }

    let brand =
      (await this.brands.findBySlug(brandSlug)) ??
      (await this.brands.findByNormalizedNameOrAlias(
        normalizeName(brandName),
        brandName,
      ));
    if (!brand) {
      try {
        brand = await this.createBrand({
          name: brandName,
          slug: brandSlug,
          aliases: [],
          status: 'ACTIVE',
        });
      } catch (error) {
        if (error instanceof BrandSlugConflictError) {
          brand = await this.brands.findBySlug(brandSlug);
        } else {
          throw error;
        }
      }
    }

    return brand && brand.status === 'ACTIVE' ? brand : null;
  }

  private async resolveOrCreateLeafCategoryForAutoCatalog(
    title: string,
    attributes?: Record<string, string>,
  ): Promise<CategoryDto | null> {
    const inferred = inferLaunchCategory(title, attributes);
    let category = await this.categories.findBySlug(inferred.slug);

    if (!category) {
      try {
        category = await this.createCategory({
          name: inferred.name,
          slug: inferred.slug,
          variantOptionKeys: [],
          defaultComparisonKeys: [],
          sortOrder: 0,
          status: 'ACTIVE',
        });
      } catch (error) {
        if (error instanceof CategorySlugConflictError) {
          category = await this.categories.findBySlug(inferred.slug);
        } else {
          throw error;
        }
      }
    }

    if (category && category.status === 'ACTIVE' && category.isLeaf) {
      return category;
    }

    const leaves = await this.categories.findMany({
      limit: 50,
    });
    return leaves.items.find((c) => c.status === 'ACTIVE' && c.isLeaf) ?? null;
  }

  private async findExistingActiveProduct(
    productSlug: string,
    productName: string,
    brandId: string,
    modelNumber?: string,
  ): Promise<ProductDto | null> {
    const bySlug = await this.products.findByIdOrSlug(productSlug);
    if (bySlug && bySlug.status === 'ACTIVE') {
      return bySlug;
    }

    const candidates = await this.products.searchActiveCandidates(
      productName,
      5,
    );
    const normalizedTargetName = normalizeName(productName);
    const normalizedModel = modelNumber?.trim().toLowerCase();

    return (
      candidates.find(
        (candidate) =>
          candidate.brandId === brandId &&
          (candidate.normalizedName === normalizedTargetName ||
            (normalizedModel !== undefined &&
              normalizedModel.length > 0 &&
              candidate.modelNumber?.trim().toLowerCase() === normalizedModel)),
      ) ?? null
    );
  }

  private async attachAutoCatalogIdentifiers(
    productId: string,
    variantId: string,
    input: AutoCatalogProductInput,
  ): Promise<void> {
    const identifiers = input.identifiers ?? [];
    for (const identifier of identifiers) {
      const trimmed = identifier.value.trim();
      if (!trimmed) {
        continue;
      }
      try {
        await this.addProductIdentifier(productId, {
          variantId,
          type: identifier.type,
          value: trimmed,
          sourceId: input.sourceId,
        });
      } catch (error) {
        if (!(error instanceof IdentifierConflictError)) {
          throw error;
        }
      }
    }
  }
}
