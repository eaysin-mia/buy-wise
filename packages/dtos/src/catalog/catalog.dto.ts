import { z } from "zod"
import {
  DatePrecisionSchema,
  IdentifierFormatSchema,
  IdentifierTypeSchema,
  ImageRightsSchema,
  LifecycleStageSchema,
  ProductOriginSchema,
  RecordStatusSchema,
  RefreshStateSchema,
  SpecDirectionSchema,
  SpecResolutionStatusSchema,
  SpecValueTypeSchema,
  UnitDimensionSchema,
} from "../enums.js"
import {
  CursorPaginationQuerySchema,
  createCursorPaginatedSchema,
} from "../pagination.dto.js"
import { VariantPriceSummarySchema } from "../prices/prices.dto.js"
import {
  CountryCodeSchema,
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  ObjectIdStringSchema,
  SlugSchema,
} from "../primitives.js"

// ── Shared Embedded Sub-Schemas ──────────────────────────────

export const CatalogImageSchema = z.object({
  url: z.string().url(),
  storageKey: z.string().min(1).optional(),
  sourceId: ObjectIdStringSchema.optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  isPrimary: z.boolean(),
  alt: z.string().max(200).optional(),
  rights: ImageRightsSchema,
})

export type CatalogImageDto = z.infer<typeof CatalogImageSchema>

export const SpecValueSchema = z.object({
  valueNumber: z.number().optional(),
  valueText: z.string().optional(),
  valueBool: z.boolean().optional(),
  unit: z.string().optional(),
})

export type SpecValueDto = z.infer<typeof SpecValueSchema>

export const ResolvedSpecSchema = z.object({
  key: z.string().min(1).max(80),
  valueType: SpecValueTypeSchema,
  valueNumber: z.number().optional(),
  valueText: z.string().optional(),
  valueBool: z.boolean().optional(),
  valueMin: z.number().optional(),
  valueMax: z.number().optional(),
  unit: z.string().optional(),
  display: z.string().min(1).max(120),
  status: SpecResolutionStatusSchema,
  claimed: SpecValueSchema.optional(),
  measured: SpecValueSchema.optional(),
  evidenceIds: z.array(ObjectIdStringSchema).max(10),
  resolvedAt: IsoDateTimeSchema,
})

export type ResolvedSpecDto = z.infer<typeof ResolvedSpecSchema>

export const ProductGenerationSchema = z.object({
  label: z.string().min(1).max(80).optional(),
  number: z.number().int().positive().optional(),
})

export type ProductGenerationDto = z.infer<typeof ProductGenerationSchema>

export const ProductLifecycleSchema = z.object({
  stage: LifecycleStageSchema,
  releasedAt: IsoDateTimeSchema.optional(),
  releasedAtPrecision: DatePrecisionSchema.optional(),
  discontinuedAt: IsoDateTimeSchema.optional(),
})

export type ProductLifecycleDto = z.infer<typeof ProductLifecycleSchema>

export const ProductFreshnessSchema = z.object({
  specsAt: IsoDateTimeSchema.optional(),
  listingsAt: IsoDateTimeSchema.optional(),
  reviewsAt: IsoDateTimeSchema.optional(),
  communityAt: IsoDateTimeSchema.optional(),
  alternativesAt: IsoDateTimeSchema.optional(),
  insightAt: IsoDateTimeSchema.optional(),
})

export type ProductFreshnessDto = z.infer<typeof ProductFreshnessSchema>

export const ProductRefreshSchema = z.object({
  state: RefreshStateSchema,
  lockedUntil: IsoDateTimeSchema.optional(),
  lastRequestedAt: IsoDateTimeSchema.optional(),
  lastCompletedAt: IsoDateTimeSchema.optional(),
  lastError: z.string().max(500).optional(),
})

export type ProductRefreshDto = z.infer<typeof ProductRefreshSchema>

export const VariantOptionSchema = z.object({
  key: z.string().trim().min(1).max(40),
  value: z.string().trim().min(1).max(80),
  displayValue: z.string().trim().min(1).max(80),
})

export type VariantOptionDto = z.infer<typeof VariantOptionSchema>

// ── Entity Schemas ───────────────────────────────────────────

export const BrandSchema = z.object({
  id: ObjectIdStringSchema,
  name: z.string().trim().min(1).max(120),
  normalizedName: z.string().trim().min(1).max(120),
  slug: SlugSchema,
  aliases: z.array(z.string().trim().min(1).max(120)).max(20),
  websiteUrl: z.string().url().optional(),
  logo: CatalogImageSchema.optional(),
  status: RecordStatusSchema,
  mergedIntoId: ObjectIdStringSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})

export type BrandDto = z.infer<typeof BrandSchema>

export const CategorySchema = z.object({
  id: ObjectIdStringSchema,
  name: z.string().trim().min(1).max(120),
  slug: SlugSchema,
  parentId: ObjectIdStringSchema.optional(),
  ancestorIds: z.array(ObjectIdStringSchema).max(10),
  depth: z.number().int().min(0).max(10),
  path: z.string().min(1).max(300),
  isLeaf: z.boolean(),
  variantOptionKeys: z.array(z.string().trim().min(1).max(40)).max(20),
  defaultComparisonKeys: z.array(z.string().trim().min(1).max(80)).max(20),
  sortOrder: z.number().int().min(0),
  status: RecordStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})

export type CategoryDto = z.infer<typeof CategorySchema>

export const SpecDefinitionSchema = z.object({
  id: ObjectIdStringSchema,
  key: z.string().trim().min(1).max(80),
  label: z.string().trim().min(1).max(120),
  group: z.string().trim().min(1).max(80),
  categoryId: ObjectIdStringSchema.nullable(),
  valueType: SpecValueTypeSchema,
  unitDimension: UnitDimensionSchema,
  canonicalUnit: z.string().trim().min(1).max(30).optional(),
  allowedUnits: z.array(z.string().trim().min(1).max(30)).max(20),
  enumValues: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  direction: SpecDirectionSchema,
  isComparable: z.boolean(),
  isFilterable: z.boolean(),
  displayOrder: z.number().int().min(0),
  description: z.string().max(300).optional(),
  status: RecordStatusSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})

export type SpecDefinitionDto = z.infer<typeof SpecDefinitionSchema>

export const ProductSchema = z.object({
  id: ObjectIdStringSchema,
  brandId: ObjectIdStringSchema,
  categoryId: ObjectIdStringSchema,
  name: z.string().trim().min(1).max(200),
  normalizedName: z.string().trim().min(1).max(200),
  slug: SlugSchema,
  aliases: z.array(z.string().trim().min(1).max(200)).max(20),
  searchText: z.string().min(1).max(1000),
  modelNumber: z.string().trim().min(1).max(80).optional(),
  seriesName: z.string().trim().min(1).max(120).optional(),
  generation: ProductGenerationSchema.optional(),
  description: z.string().max(500).optional(),
  lifecycle: ProductLifecycleSchema,
  officialUrl: z.string().url().optional(),
  images: z.array(CatalogImageSchema).max(12),
  specs: z.array(ResolvedSpecSchema).max(100),
  defaultVariantId: ObjectIdStringSchema,
  variantCount: z.number().int().min(1),
  freshness: ProductFreshnessSchema,
  refresh: ProductRefreshSchema,
  origin: ProductOriginSchema,
  status: RecordStatusSchema,
  mergedIntoId: ObjectIdStringSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})

export type ProductDto = z.infer<typeof ProductSchema>

export const ProductVariantSchema = z.object({
  id: ObjectIdStringSchema,
  productId: ObjectIdStringSchema,
  variantKey: z.string().trim().min(1).max(200),
  label: z.string().trim().min(1).max(160),
  options: z.array(VariantOptionSchema).max(10),
  isDefault: z.boolean(),
  isBundle: z.boolean(),
  bundleNote: z.string().max(300).optional(),
  specOverrides: z.array(ResolvedSpecSchema).max(50),
  images: z.array(CatalogImageSchema).max(12),
  status: RecordStatusSchema,
  mergedIntoId: ObjectIdStringSchema.optional(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
})

export type ProductVariantDto = z.infer<typeof ProductVariantSchema>

export const ProductIdentifierSchema = z.object({
  id: ObjectIdStringSchema,
  type: IdentifierTypeSchema,
  value: z.string().trim().min(1).max(120),
  scopeKey: z.string().trim().min(1).max(120),
  productId: ObjectIdStringSchema,
  variantId: ObjectIdStringSchema.optional(),
  originalFormat: IdentifierFormatSchema.optional(),
  sourceId: ObjectIdStringSchema.optional(),
  evidenceId: ObjectIdStringSchema.optional(),
  createdAt: IsoDateTimeSchema,
})

export type ProductIdentifierDto = z.infer<typeof ProductIdentifierSchema>

// ── Request & Response Envelopes ─────────────────────────────
export const CreateBrandSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: SlugSchema,
  aliases: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  websiteUrl: z.string().url().optional(),
  logo: CatalogImageSchema.optional(),
  status: RecordStatusSchema.default("ACTIVE"),
})

export type CreateBrandDto = z.infer<typeof CreateBrandSchema>

export const UpdateBrandSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  slug: SlugSchema.optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  websiteUrl: z.string().url().optional(),
  logo: CatalogImageSchema.optional(),
  status: RecordStatusSchema.optional(),
})

export type UpdateBrandDto = z.infer<typeof UpdateBrandSchema>

export const CreateCategorySchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: SlugSchema,
  parentId: ObjectIdStringSchema.optional(),
  variantOptionKeys: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .default([]),
  defaultComparisonKeys: z
    .array(z.string().trim().min(1).max(80))
    .max(20)
    .default([]),
  sortOrder: z.number().int().min(0).default(0),
  status: RecordStatusSchema.default("ACTIVE"),
})

export type CreateCategoryDto = z.infer<typeof CreateCategorySchema>

export const UpdateCategorySchema = CreateCategorySchema.partial().omit({
  slug: true,
})

export type UpdateCategoryDto = z.infer<typeof UpdateCategorySchema>

export const CreateSpecDefinitionSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9_]+$/),
  label: z.string().trim().min(1).max(120),
  group: z.string().trim().min(1).max(80),
  categoryId: ObjectIdStringSchema.nullable(),
  valueType: SpecValueTypeSchema,
  unitDimension: UnitDimensionSchema.default("NONE"),
  canonicalUnit: z.string().trim().min(1).max(30).optional(),
  allowedUnits: z.array(z.string().trim().min(1).max(30)).max(20).default([]),
  enumValues: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  direction: SpecDirectionSchema.default("NEUTRAL"),
  isComparable: z.boolean().default(true),
  isFilterable: z.boolean().default(false),
  displayOrder: z.number().int().min(0).default(0),
  description: z.string().max(300).optional(),
  status: RecordStatusSchema.default("ACTIVE"),
})

export type CreateSpecDefinitionDto = z.infer<typeof CreateSpecDefinitionSchema>

export const UpdateSpecDefinitionSchema =
  CreateSpecDefinitionSchema.partial().omit({ key: true, categoryId: true })

export type UpdateSpecDefinitionDto = z.infer<typeof UpdateSpecDefinitionSchema>

export const CreateProductSchema = z.object({
  brandId: ObjectIdStringSchema,
  categoryId: ObjectIdStringSchema,
  name: z.string().trim().min(1).max(200),
  slug: SlugSchema,
  aliases: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  modelNumber: z.string().trim().min(1).max(80).optional(),
  seriesName: z.string().trim().min(1).max(120).optional(),
  generation: ProductGenerationSchema.optional(),
  description: z.string().max(500).optional(),
  lifecycle: ProductLifecycleSchema.default({ stage: "CURRENT" }),
  officialUrl: z.string().url().optional(),
  images: z.array(CatalogImageSchema).max(12).default([]),
  origin: ProductOriginSchema.default("ADMIN"),
  status: RecordStatusSchema.default("ACTIVE"),
})

export type CreateProductDto = z.infer<typeof CreateProductSchema>

export const UpdateProductSchema = CreateProductSchema.partial().omit({
  slug: true,
  origin: true,
})

export type UpdateProductDto = z.infer<typeof UpdateProductSchema>

export const CreateProductVariantSchema = z.object({
  label: z.string().trim().min(1).max(160),
  options: z.array(VariantOptionSchema).max(10).default([]),
  isDefault: z.boolean().default(false),
  isBundle: z.boolean().default(false),
  bundleNote: z.string().max(300).optional(),
  images: z.array(CatalogImageSchema).max(12).default([]),
  status: RecordStatusSchema.default("ACTIVE"),
})

export type CreateProductVariantDto = z.infer<typeof CreateProductVariantSchema>

export const UpdateProductVariantSchema =
  CreateProductVariantSchema.partial().omit({ options: true })

export type UpdateProductVariantDto = z.infer<typeof UpdateProductVariantSchema>

export const MergeEntitySchema = z.object({
  intoId: ObjectIdStringSchema,
})

export type MergeEntityDto = z.infer<typeof MergeEntitySchema>

export const CreateProductIdentifierSchema = z.object({
  type: IdentifierTypeSchema,
  value: z.string().trim().min(1).max(120),
  variantId: ObjectIdStringSchema.optional(),
  originalFormat: IdentifierFormatSchema.optional(),
  sourceId: ObjectIdStringSchema.optional(),
})

export type CreateProductIdentifierDto = z.infer<
  typeof CreateProductIdentifierSchema
>

export const DeleteProductIdentifierSchema = z.object({
  identifierId: ObjectIdStringSchema,
})

export type DeleteProductIdentifierDto = z.infer<
  typeof DeleteProductIdentifierSchema
>

export const ProductRedirectSchema = z.object({
  redirectTo: z.string().min(1),
})

export type ProductRedirectDto = z.infer<typeof ProductRedirectSchema>

export const ProductReadResponseSchema = z.union([
  ProductSchema,
  ProductRedirectSchema,
])

export type ProductReadResponseDto = z.infer<typeof ProductReadResponseSchema>

// ── Query & Paginated List Schemas ───────────────────────────
export const ListBrandsQuerySchema = CursorPaginationQuerySchema.extend({
  prefix: z.string().trim().min(1).max(40).optional(),
})

export type ListBrandsQueryDto = z.infer<typeof ListBrandsQuerySchema>

export const ListCategoriesQuerySchema = CursorPaginationQuerySchema.extend({
  parent: ObjectIdStringSchema.optional(),
})

export type ListCategoriesQueryDto = z.infer<typeof ListCategoriesQuerySchema>

export const ListSpecDefinitionsQuerySchema = z.object({
  categoryId: ObjectIdStringSchema,
})

export type ListSpecDefinitionsQueryDto = z.infer<
  typeof ListSpecDefinitionsQuerySchema
>

export const BrandListResponseSchema = createCursorPaginatedSchema(BrandSchema)
export type BrandListResponseDto = z.infer<typeof BrandListResponseSchema>

export const CategoryListResponseSchema =
  createCursorPaginatedSchema(CategorySchema)
export type CategoryListResponseDto = z.infer<typeof CategoryListResponseSchema>

export const ProductVariantListResponseSchema =
  createCursorPaginatedSchema(ProductVariantSchema)
export type ProductVariantListResponseDto = z.infer<
  typeof ProductVariantListResponseSchema
>

export const ResolveInputTypeSchema = z.enum([
  "PRODUCT_NAME",
  "MODEL_NUMBER",
  "URL",
  "CATEGORY",
])
export type ResolveInputType = z.infer<typeof ResolveInputTypeSchema>

export const ResolveProductSchema = z.object({
  input: z.string().trim().min(1).max(2000),
  inputType: ResolveInputTypeSchema,
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
})
export type ResolveProductDto = z.infer<typeof ResolveProductSchema>

export const ResolveProductResponseSchema = z.object({
  status: z.enum(["MATCHED", "QUEUED", "UNMATCHED"]),
  productId: ObjectIdStringSchema.optional(),
  variantId: ObjectIdStringSchema.optional(),
  listingId: ObjectIdStringSchema.optional(),
  jobId: ObjectIdStringSchema.optional(),
  candidates: z.array(ObjectIdStringSchema).max(10).default([]),
})
export type ResolveProductResponseDto = z.infer<
  typeof ResolveProductResponseSchema
>

export const ProductRefreshResponseSchema = z.object({
  productId: ObjectIdStringSchema,
  state: RefreshStateSchema,
  lockedUntil: IsoDateTimeSchema,
  jobId: ObjectIdStringSchema.optional(),
})
export type ProductRefreshResponseDto = z.infer<
  typeof ProductRefreshResponseSchema
>

// ── Search & Compare Schemas ─────────────────────────────────
export const SearchProductsQuerySchema = CursorPaginationQuerySchema.extend({
  q: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().min(1).max(120).optional(),
  brand: z.string().trim().min(1).max(120).optional(),
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
})
export type SearchProductsQueryDto = z.infer<typeof SearchProductsQuerySchema>

export const SearchProductsResponseSchema = createCursorPaginatedSchema(
  ProductSchema
).extend({
  brands: z.array(BrandSchema).max(50).default([]),
  categories: z.array(CategorySchema).max(50).default([]),
})
export type SearchProductsResponseDto = z.infer<
  typeof SearchProductsResponseSchema
>

export const CompareQuerySchema = z.object({
  variantIds: z
    .string()
    .trim()
    .min(1)
    .transform((raw) =>
      raw
        .split(",")
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
    .pipe(z.array(ObjectIdStringSchema).min(1).max(3)),
  country: CountryCodeSchema.default("BD"),
  currency: CurrencyCodeSchema.default("BDT"),
})
export type CompareQueryDto = z.infer<typeof CompareQuerySchema>

export const CompareVariantItemSchema = z.object({
  product: ProductSchema,
  variant: ProductVariantSchema,
  brand: BrandSchema.nullable(),
  category: CategorySchema.nullable(),
  specs: z.array(ResolvedSpecSchema).max(100),
  priceSummary: VariantPriceSummarySchema.nullable(),
})
export type CompareVariantItemDto = z.infer<typeof CompareVariantItemSchema>

export const CompareSpecCellSchema = z.object({
  variantId: ObjectIdStringSchema,
  spec: ResolvedSpecSchema.nullable(),
})
export type CompareSpecCellDto = z.infer<typeof CompareSpecCellSchema>

export const CompareSpecRowSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  group: z.string().min(1),
  unit: z.string().optional(),
  direction: SpecDirectionSchema,
  hasDifference: z.boolean(),
  cells: z.array(CompareSpecCellSchema).max(3),
})
export type CompareSpecRowDto = z.infer<typeof CompareSpecRowSchema>

export const CompareResponseSchema = z.object({
  country: CountryCodeSchema,
  currency: CurrencyCodeSchema,
  items: z.array(CompareVariantItemSchema).max(3),
  specRows: z.array(CompareSpecRowSchema).max(100),
})
export type CompareResponseDto = z.infer<typeof CompareResponseSchema>
