import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import {
  SlugSchema,
  SpecDirectionSchema,
  SpecValueTypeSchema,
  UnitDimensionSchema,
} from '@buywise/dtos';
import { VariantOptionSchema } from '@buywise/dtos/catalog';
import { z } from 'zod';
import { AppModule } from '../app.module.js';
import { CatalogDomain } from '#modules/catalog/domain/catalog.domain.js';
import { SpecDefinitionConflictError } from '#modules/catalog/catalog.errors.js';
import { BrandRepository } from '#modules/catalog/repositories/brand/brand.repository.js';
import { CategoryRepository } from '#modules/catalog/repositories/category/category.repository.js';
import { ProductRepository } from '#modules/catalog/repositories/product/product.repository.js';
import { ProductVariantRepository } from '#modules/catalog/repositories/product-variant/product-variant.repository.js';
import { buildCanonicalVariantKey } from '#modules/catalog/domain/catalog.normalizers.js';

const BrandFixtureSchema = z.array(
  z.object({
    name: z.string().min(1),
    slug: SlugSchema,
    aliases: z.array(z.string()).default([]),
    websiteUrl: z.string().url().optional(),
  }),
);

const CategoryFixtureSchema = z.array(
  z.object({
    name: z.string().min(1),
    slug: SlugSchema,
    parentSlug: SlugSchema.nullable(),
    variantOptionKeys: z.array(z.string()).default([]),
    defaultComparisonKeys: z.array(z.string()).default([]),
    sortOrder: z.number().int().min(0).default(0),
  }),
);

const SpecDefinitionFixtureSchema = z.array(
  z.object({
    key: z.string().min(1),
    label: z.string().min(1),
    group: z.string().min(1),
    categorySlug: SlugSchema.nullable(),
    valueType: SpecValueTypeSchema,
    unitDimension: UnitDimensionSchema,
    canonicalUnit: z.string().optional(),
    allowedUnits: z.array(z.string()).default([]),
    direction: SpecDirectionSchema,
    isComparable: z.boolean(),
    isFilterable: z.boolean(),
    displayOrder: z.number().int().min(0),
  }),
);

const ProductFixtureSchema = z.array(
  z.object({
    brandSlug: SlugSchema,
    categorySlug: SlugSchema,
    name: z.string().min(1),
    slug: SlugSchema,
    aliases: z.array(z.string()).default([]),
    modelNumber: z.string().optional(),
    variants: z
      .array(
        z.object({
          label: z.string().min(1),
          isDefault: z.boolean(),
          options: z.array(VariantOptionSchema),
        }),
      )
      .min(1),
  }),
);

async function loadFixture<T>(
  fixturesDir: string,
  filename: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const raw = await readFile(join(fixturesDir, filename), 'utf8');
  return schema.parse(JSON.parse(raw));
}

async function runSeed(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const catalog = app.get(CatalogDomain);
    const brandsRepo = app.get(BrandRepository);
    const categoriesRepo = app.get(CategoryRepository);
    const productsRepo = app.get(ProductRepository);
    const variantsRepo = app.get(ProductVariantRepository);

    const currentDir = dirname(fileURLToPath(import.meta.url));
    const fixturesDir = join(currentDir, 'fixtures');

    const brandFixtures = await loadFixture(
      fixturesDir,
      'brands.json',
      BrandFixtureSchema,
    );
    const brandBySlug = new Map<string, string>();
    let brandCount = 0;

    for (const item of brandFixtures) {
      const existing = await brandsRepo.findBySlug(item.slug);
      const brand =
        existing ??
        (await catalog.createBrand({
          name: item.name,
          slug: item.slug,
          aliases: item.aliases,
          websiteUrl: item.websiteUrl,
          status: 'ACTIVE',
        }));
      brandBySlug.set(brand.slug, brand.id);
      brandCount += 1;
    }

    const categoryFixtures = await loadFixture(
      fixturesDir,
      'categories.json',
      CategoryFixtureSchema,
    );
    const categoryBySlug = new Map<string, string>();
    let categoryCount = 0;

    for (const item of categoryFixtures) {
      const existing = await categoriesRepo.findBySlug(item.slug);
      const parentId = item.parentSlug
        ? categoryBySlug.get(item.parentSlug)
        : undefined;
      const category =
        existing ??
        (await catalog.createCategory({
          name: item.name,
          slug: item.slug,
          parentId,
          variantOptionKeys: item.variantOptionKeys,
          defaultComparisonKeys: item.defaultComparisonKeys,
          sortOrder: item.sortOrder,
          status: 'ACTIVE',
        }));
      categoryBySlug.set(category.slug, category.id);
      categoryCount += 1;
    }

    const specFixtures = await loadFixture(
      fixturesDir,
      'spec-definitions.json',
      SpecDefinitionFixtureSchema,
    );
    for (const item of specFixtures) {
      const categoryId = item.categorySlug
        ? (categoryBySlug.get(item.categorySlug) ?? null)
        : null;
      if (item.categorySlug && !categoryId) {
        continue;
      }
      const existingSpecs = categoryId
        ? await catalog.listSpecDefinitions(categoryId)
        : [];
      const alreadyExists = existingSpecs.some(
        (s) => s.key === item.key && s.categoryId === categoryId,
      );
      if (!alreadyExists) {
        try {
          await catalog.createSpecDefinition({
            key: item.key,
            label: item.label,
            group: item.group,
            categoryId,
            valueType: item.valueType,
            unitDimension: item.unitDimension,
            canonicalUnit: item.canonicalUnit,
            allowedUnits: item.allowedUnits,
            direction: item.direction,
            isComparable: item.isComparable,
            isFilterable: item.isFilterable,
            displayOrder: item.displayOrder,
            status: 'ACTIVE',
          });
        } catch (err) {
          if (!(err instanceof SpecDefinitionConflictError)) {
            throw err;
          }
        }
      }
    }

    const productFiles = ['smartphones.json', 'laptops.json', 'tws-audio.json'];
    let productCount = 0;
    let variantCount = 0;

    for (const file of productFiles) {
      const productFixtures = await loadFixture(
        fixturesDir,
        file,
        ProductFixtureSchema,
      );
      for (const item of productFixtures) {
        const brandId = brandBySlug.get(item.brandSlug);
        const categoryId = categoryBySlug.get(item.categorySlug);
        if (!brandId || !categoryId) {
          throw new Error(
            `Missing brand "${item.brandSlug}" or category "${item.categorySlug}" for product "${item.slug}"`,
          );
        }

        const existingProduct = await productsRepo.findByIdOrSlug(item.slug);
        const product =
          existingProduct ??
          (await catalog.createProduct({
            brandId,
            categoryId,
            name: item.name,
            slug: item.slug,
            aliases: item.aliases,
            modelNumber: item.modelNumber,
            images: [],
            lifecycle: { stage: 'CURRENT' },
            origin: 'ADMIN',
            status: 'ACTIVE',
          }));
        productCount += 1;

        const existingVariants = await variantsRepo.findByProduct(product.id);
        const existingKeys = new Set(existingVariants.map((v) => v.variantKey));

        for (const variant of item.variants) {
          const variantKey = buildCanonicalVariantKey(variant.options);
          if (!existingKeys.has(variantKey)) {
            await catalog.createProductVariant(product.id, {
              label: variant.label,
              options: variant.options,
              isDefault: variant.isDefault,
              isBundle: false,
              images: [],
              status: 'ACTIVE',
            });
            existingKeys.add(variantKey);
          }
          variantCount += 1;
        }
      }
    }

    console.log(
      `Seeded ${brandCount} brands, ${categoryCount} categories, ${productCount} products, ${variantCount} variants.`,
    );
  } finally {
    await app.close();
  }
}

await runSeed();
