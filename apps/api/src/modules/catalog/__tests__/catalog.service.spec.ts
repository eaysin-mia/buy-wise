import { Test } from '@nestjs/testing';
import type {
  BrandDto,
  CategoryDto,
  ProductDto,
  ProductVariantDto,
} from '@buywise/dtos/catalog';
import { describe, expect, it, vi } from 'vitest';
import {
  type TransactionContext,
  TransactionService,
} from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { CatalogService } from '../application/catalog.service.js';
import { MergeCatalogUseCase } from '../application/merge-catalog.use-case.js';
import {
  BrandSlugConflictError,
  BrandSlugImmutableError,
  CatalogMergeError,
  CategoryNotLeafError,
  VariantKeyConflictError,
} from '../domain/catalog.errors.js';
import { BrandRepository } from '../repositories/brand/brand.repository.js';
import { CategoryRepository } from '../repositories/category/category.repository.js';
import { ProductIdentifierRepository } from '../repositories/product-identifier/product-identifier.repository.js';
import { ProductVariantRepository } from '../repositories/product-variant/product-variant.repository.js';
import { ProductRepository } from '../repositories/product/product.repository.js';
import { SpecDefinitionRepository } from '../repositories/spec-definition/spec-definition.repository.js';

const NOW = '2026-12-01T00:00:00.000Z';
const BRAND_ID = '65f1a2b3c4d5e6f7a8b9c001';
const CAT_ID = '65f1a2b3c4d5e6f7a8b9c002';
const PROD_A_ID = '65f1a2b3c4d5e6f7a8b9c003';
const PROD_B_ID = '65f1a2b3c4d5e6f7a8b9c004';
const VAR_A_ID = '65f1a2b3c4d5e6f7a8b9c005';

function makeBrand(overrides: Partial<BrandDto> = {}): BrandDto {
  return {
    id: BRAND_ID,
    name: 'Samsung',
    normalizedName: 'samsung',
    slug: 'samsung',
    aliases: [],
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCategory(overrides: Partial<CategoryDto> = {}): CategoryDto {
  return {
    id: CAT_ID,
    name: 'Smartphones',
    slug: 'smartphones',
    ancestorIds: [],
    depth: 0,
    path: 'smartphones',
    isLeaf: true,
    variantOptionKeys: ['color', 'storage'],
    defaultComparisonKeys: [],
    sortOrder: 1,
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<ProductDto> = {}): ProductDto {
  return {
    id: PROD_A_ID,
    brandId: BRAND_ID,
    categoryId: CAT_ID,
    name: 'Galaxy S25',
    normalizedName: 'galaxy s25',
    slug: 'samsung-galaxy-s25',
    aliases: [],
    searchText: 'Samsung Galaxy S25',
    lifecycle: { stage: 'CURRENT' },
    images: [],
    specs: [],
    defaultVariantId: VAR_A_ID,
    variantCount: 1,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeVariant(
  overrides: Partial<ProductVariantDto> = {},
): ProductVariantDto {
  return {
    id: VAR_A_ID,
    productId: PROD_A_ID,
    variantKey: 'default',
    label: 'Default',
    options: [],
    isDefault: true,
    isBundle: false,
    specOverrides: [],
    images: [],
    status: 'ACTIVE',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

async function createHarness() {
  const fakeTx: TransactionContext = { __txBrand: 'TransactionContext' };

  const auditRecord = vi.fn<AdminAuditLogService['record']>(async () => ({
    id: '65f1a2b3c4d5e6f7a8b9c099',
    actorUserId: 'editor-1',
    action: 'PRODUCT_MERGE',
    targetType: 'PRODUCT',
    targetId: PROD_B_ID,
    summary: 'Merged',
    createdAt: NOW,
  }));

  const brandCreate = vi.fn<BrandRepository['create']>();
  const brandFindById = vi.fn<BrandRepository['findById']>();
  const categoryFindById = vi.fn<CategoryRepository['findById']>();
  const productFindById = vi.fn<ProductRepository['findById']>();
  const productFindByIdOrSlug = vi.fn<ProductRepository['findByIdOrSlug']>();
  const productCreate = vi.fn<ProductRepository['create']>();
  const productSetMerged = vi.fn<ProductRepository['setMerged']>();
  const productClaimRefreshLease =
    vi.fn<ProductRepository['claimRefreshLease']>();
  const productIncrementVariantCount =
    vi.fn<ProductRepository['incrementVariantCount']>();
  const variantCreate = vi.fn<ProductVariantRepository['create']>();
  const variantFindByProduct = vi.fn<ProductVariantRepository['findByProduct']>(
    async () => [],
  );
  const variantRepointSingle =
    vi.fn<ProductVariantRepository['repointSingleToProduct']>();
  const variantSetMerged = vi.fn<ProductVariantRepository['setMerged']>();
  const variantUnsetDefault =
    vi.fn<ProductVariantRepository['unsetDefaultForProduct']>();
  const identifierRepointProduct = vi.fn<
    ProductIdentifierRepository['repointProduct']
  >(async () => 2);
  const identifierRepointVariant = vi.fn<
    ProductIdentifierRepository['repointVariant']
  >(async () => 1);

  const moduleRef = await Test.createTestingModule({
    providers: [
      CatalogService,
      MergeCatalogUseCase,
      {
        provide: TransactionService,
        useValue: {
          withTransaction: vi.fn(
            async <T>(fn: (tx: TransactionContext) => Promise<T>): Promise<T> =>
              fn(fakeTx),
          ),
        },
      },
      {
        provide: AdminAuditLogService,
        useValue: { record: auditRecord },
      },
      {
        provide: BrandRepository,
        useValue: {
          create: brandCreate,
          findById: brandFindById,
          findBySlug: vi.fn(),
          findMany: vi.fn(),
          updateById: vi.fn(),
        },
      },
      {
        provide: CategoryRepository,
        useValue: {
          findById: categoryFindById,
          findBySlug: vi.fn(),
          findMany: vi.fn(),
          create: vi.fn(),
          setLeaf: vi.fn(),
          updateById: vi.fn(),
        },
      },
      {
        provide: SpecDefinitionRepository,
        useValue: {
          findByCategoryWithAncestors: vi.fn(),
          create: vi.fn(),
          updateById: vi.fn(),
        },
      },
      {
        provide: ProductRepository,
        useValue: {
          nextId: vi.fn(() => '65f1a2b3c4d5e6f7a8b9c099'),
          findById: productFindById,
          findByIdOrSlug: productFindByIdOrSlug,
          create: productCreate,
          updateById: vi.fn(),
          setMerged: productSetMerged,
          claimRefreshLease: productClaimRefreshLease,
          releaseRefreshState: vi.fn(),
          incrementVariantCount: productIncrementVariantCount,
          searchActiveCandidates: vi.fn(),
        },
      },
      {
        provide: ProductVariantRepository,
        useValue: {
          findById: vi.fn(),
          findByProduct: variantFindByProduct,
          create: variantCreate,
          updateById: vi.fn(),
          unsetDefaultForProduct: variantUnsetDefault,
          repointSingleToProduct: variantRepointSingle,
          setMerged: variantSetMerged,
        },
      },
      {
        provide: ProductIdentifierRepository,
        useValue: {
          findByScopedValue: vi.fn(),
          create: vi.fn(),
          deleteByIdAndProduct: vi.fn(),
          repointProduct: identifierRepointProduct,
          repointVariant: identifierRepointVariant,
        },
      },
    ],
  }).compile();

  return {
    catalog: moduleRef.get(CatalogService),
    mergeCatalog: moduleRef.get(MergeCatalogUseCase),
    auditRecord,
    brandCreate,
    brandFindById,
    categoryFindById,
    productFindById,
    productFindByIdOrSlug,
    productCreate,
    productSetMerged,
    productClaimRefreshLease,
    variantCreate,
    variantFindByProduct,
    variantRepointSingle,
    variantSetMerged,
    identifierRepointProduct,
    identifierRepointVariant,
  };
}

describe('CatalogService & MergeCatalogUseCase', () => {
  it('propagates BrandSlugConflictError on duplicate brand slug', async () => {
    const h = await createHarness();
    h.brandCreate.mockRejectedValueOnce(new BrandSlugConflictError('samsung'));

    await expect(
      h.catalog.createBrand({
        name: 'Samsung',
        slug: 'samsung',
        aliases: [],
        status: 'ACTIVE',
      }),
    ).rejects.toBeInstanceOf(BrandSlugConflictError);
  });

  it('throws BrandSlugImmutableError when attempting to change brand slug', async () => {
    const h = await createHarness();
    h.brandFindById.mockResolvedValueOnce(makeBrand({ slug: 'samsung' }));

    await expect(
      h.catalog.updateBrand(BRAND_ID, { slug: 'samsung-new' }, 'editor-1'),
    ).rejects.toBeInstanceOf(BrandSlugImmutableError);
  });

  it('throws CategoryNotLeafError when creating a product under a branch category', async () => {
    const h = await createHarness();
    h.brandFindById.mockResolvedValueOnce(makeBrand());
    h.categoryFindById.mockResolvedValueOnce(makeCategory({ isLeaf: false }));

    await expect(
      h.catalog.createProduct({
        brandId: BRAND_ID,
        categoryId: CAT_ID,
        name: 'Galaxy S25',
        slug: 'samsung-galaxy-s25',
        aliases: [],
        images: [],
        lifecycle: { stage: 'CURRENT' },
        origin: 'ADMIN',
        status: 'ACTIVE',
      }),
    ).rejects.toBeInstanceOf(CategoryNotLeafError);
  });

  it('creates product and default variant when category is a leaf', async () => {
    const h = await createHarness();
    h.brandFindById.mockResolvedValueOnce(makeBrand());
    h.categoryFindById.mockResolvedValueOnce(makeCategory({ isLeaf: true }));
    h.variantCreate.mockResolvedValueOnce(makeVariant());
    h.productCreate.mockResolvedValueOnce(makeProduct());

    const created = await h.catalog.createProduct({
      brandId: BRAND_ID,
      categoryId: CAT_ID,
      name: 'Galaxy S25',
      slug: 'samsung-galaxy-s25',
      aliases: [],
      images: [],
      lifecycle: { stage: 'CURRENT' },
      origin: 'ADMIN',
      status: 'ACTIVE',
    });

    expect(created.slug).toBe('samsung-galaxy-s25');
    expect(h.variantCreate).toHaveBeenCalledWith(
      expect.objectContaining({ variantKey: 'default', isDefault: true }),
      expect.anything(),
    );
  });

  it('normalizes variant options into sorted variantKey and propagates conflicts', async () => {
    const h = await createHarness();
    h.productFindById.mockResolvedValueOnce(makeProduct());
    h.variantCreate.mockRejectedValueOnce(
      new VariantKeyConflictError('color=black|storage=512gb'),
    );

    await expect(
      h.catalog.createProductVariant(PROD_A_ID, {
        label: 'Black / 512 GB',
        options: [
          { key: 'storage', value: '512 GB', displayValue: '512 GB' },
          { key: 'color', value: 'Black', displayValue: 'Black' },
        ],
        isDefault: false,
        isBundle: false,
        images: [],
        status: 'ACTIVE',
      }),
    ).rejects.toBeInstanceOf(VariantKeyConflictError);

    expect(h.variantCreate).toHaveBeenCalledWith(
      expect.objectContaining({ variantKey: 'color=black|storage=512gb' }),
      expect.anything(),
    );
  });

  it('returns redirectTo payload when reading a MERGED product', async () => {
    const h = await createHarness();
    h.productFindByIdOrSlug.mockResolvedValueOnce(
      makeProduct({ status: 'MERGED', mergedIntoId: PROD_B_ID }),
    );
    h.productFindById.mockResolvedValueOnce(
      makeProduct({ id: PROD_B_ID, slug: 'samsung-galaxy-s25-ultra' }),
    );

    const res = await h.catalog.getProductByIdOrSlug('samsung-galaxy-s25');
    expect(res).toEqual({ redirectTo: '/p/samsung-galaxy-s25-ultra' });
  });

  it('rejects self-merge with CatalogMergeError', async () => {
    const h = await createHarness();
    expect(() =>
      h.mergeCatalog.mergeProducts(PROD_A_ID, PROD_A_ID, 'editor-1'),
    ).toThrow(CatalogMergeError);
  });

  it('repoints non-colliding variants, merges colliding variants, and logs audit entry on merge', async () => {
    const h = await createHarness();
    const VAR_B_ID = '65f1a2b3c4d5e6f7a8b9c006';
    const VAR_EXTRA_ID = '65f1a2b3c4d5e6f7a8b9c007';

    h.productFindById
      .mockResolvedValueOnce(
        makeProduct({ id: PROD_A_ID, slug: 'old-slug', status: 'ACTIVE' }),
      )
      .mockResolvedValueOnce(
        makeProduct({ id: PROD_B_ID, slug: 'new-slug', status: 'ACTIVE' }),
      );

    h.variantFindByProduct
      .mockResolvedValueOnce([
        makeVariant({
          id: VAR_A_ID,
          productId: PROD_A_ID,
          variantKey: 'default',
        }),
        makeVariant({
          id: VAR_EXTRA_ID,
          productId: PROD_A_ID,
          variantKey: 'color=blue',
        }),
      ])
      .mockResolvedValueOnce([
        makeVariant({
          id: VAR_B_ID,
          productId: PROD_B_ID,
          variantKey: 'default',
        }),
      ]);

    const target = await h.mergeCatalog.mergeProducts(
      PROD_A_ID,
      PROD_B_ID,
      'editor-1',
    );

    expect(target.id).toBe(PROD_B_ID);
    expect(h.identifierRepointVariant).toHaveBeenCalledWith(
      VAR_A_ID,
      VAR_B_ID,
      expect.anything(),
    );
    expect(h.variantSetMerged).toHaveBeenCalledWith(
      VAR_A_ID,
      VAR_B_ID,
      expect.anything(),
    );
    expect(h.variantRepointSingle).toHaveBeenCalledWith(
      VAR_EXTRA_ID,
      PROD_B_ID,
      expect.anything(),
    );
    expect(h.identifierRepointProduct).toHaveBeenCalledWith(
      PROD_A_ID,
      PROD_B_ID,
      expect.anything(),
    );
    expect(h.productSetMerged).toHaveBeenCalledWith(
      PROD_A_ID,
      PROD_B_ID,
      expect.anything(),
    );
    expect(h.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'editor-1',
        action: 'PRODUCT_MERGE',
        targetType: 'PRODUCT',
        targetId: PROD_B_ID,
      }),
      expect.anything(),
    );
  });

  it('rejects category cycle when moving a category under itself', async () => {
    const h = await createHarness();
    h.categoryFindById.mockResolvedValueOnce(makeCategory({ id: CAT_ID }));

    await expect(
      h.catalog.updateCategory(CAT_ID, { parentId: CAT_ID }),
    ).rejects.toBeInstanceOf(CatalogMergeError);
  });

  it('claims and reuses atomic product refresh leases', async () => {
    const h = await createHarness();
    const lockedUntil = '2026-12-01T00:15:00.000Z';
    const queuedProduct = makeProduct({
      refresh: { state: 'QUEUED', lockedUntil },
    });

    h.productClaimRefreshLease
      .mockResolvedValueOnce({ acquired: true, product: queuedProduct })
      .mockResolvedValueOnce({ acquired: false, product: queuedProduct });

    const first = await h.catalog.claimProductRefreshLease(PROD_A_ID);
    const second = await h.catalog.claimProductRefreshLease(PROD_A_ID);

    expect(first.acquired).toBe(true);
    expect(second.acquired).toBe(false);
    expect(second.product.refresh.lockedUntil).toBe(lockedUntil);
  });
});
