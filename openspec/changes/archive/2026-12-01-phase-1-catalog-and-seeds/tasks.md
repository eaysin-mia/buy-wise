# Tasks

## Group 1: Shared DTOs & Primitives (`packages/dtos`)

- [x] **1.1 — Add root primitives & enums, replace offset pagination (`packages/dtos/src/`)**
  - Create `primitives.ts`: `SlugSchema` (`^[a-z0-9]+(?:-[a-z0-9]+)*$`, min 2, max 80) and `ObjectIdStringSchema` (`^[a-f0-9]{24}$`, length 24); re-export from `index.ts`.
  - Replace `PaginationQuerySchema` / `PaginationQueryDto` in `pagination.dto.ts` with `CursorPaginationQuerySchema` (`limit` 1–100 default 20, `cursor` optional string), `CursorPaginationQueryDto`, and `createCursorPaginatedSchema(itemSchema)`.
  - Update `enums.ts`: add `RecordStatusSchema`, `LifecycleStageSchema`, `DatePrecisionSchema`, `RefreshStateSchema`, `ImageRightsSchema`, `IdentifierTypeSchema`, `SpecValueTypeSchema`, `SpecDirectionSchema`, `SpecResolutionStatusSchema`, `UnitDimensionSchema`, `AdminActionSchema`, `AuditTargetTypeSchema`, `UserRoleSchema` (and inferred types) matching `DATA_MODEL.md` §3.

- [x] **1.2 — Add `@buywise/dtos/admin` subpath**
  - Create `packages/dtos/src/admin/admin.dto.ts` + `index.ts`: `AdminAuditLogSchema`, `AdminAuditLogDto`, `AuditLogQuerySchema` (filters: `targetType?`, `targetId?`, `actorUserId?`, `cursor?`, `limit?`).
  - Wire `"./admin"` export in `packages/dtos/package.json`.

- [x] **1.3 — Add `@buywise/dtos/catalog` entity schemas**
  - Create `packages/dtos/src/catalog/catalog.dto.ts` + `index.ts`:
    - Shared embedded schemas: `ImageSchema`, `SpecValueSchema`, `ResolvedSpecSchema` (`evidenceIds` capped at 10 per `DATA_MODEL.md` §6).
    - `BrandSchema` / `BrandDto` (`normalizedName`, `aliases`, `websiteUrl?`, `logo?`, `status`, `mergedIntoId?`).
    - `CategorySchema` / `CategoryDto` (`parentId?`, `ancestorIds`, `depth`, `path`, `isLeaf`, `variantOptionKeys`, `defaultComparisonKeys`, `sortOrder`, `status`).
    - `SpecDefinitionSchema` / `SpecDefinitionDto` (`group`, `categoryId` nullable, `valueType`, `unitDimension`, `canonicalUnit?`, `allowedUnits`, `enumValues?`, `direction`, `isComparable`, `isFilterable`, `displayOrder`, `description?`, `status`).
    - `ProductSchema` / `ProductDto` (`brandId`, `categoryId`, `normalizedName`, `aliases`, `searchText`, `modelNumber?`, `seriesName?`, `generation?`, `description?`, `lifecycle`, `officialUrl?`, `images` max 12, `specs`, `defaultVariantId`, `variantCount`, `freshness`, `refresh`, `origin`, `status`, `mergedIntoId?`).
    - `ProductVariantSchema` / `ProductVariantDto` (`productId`, `variantKey`, `label`, `options`, `isDefault`, `isBundle`, `bundleNote?`, `specOverrides`, `images` max 12, `status`, `mergedIntoId?`).
    - `ProductIdentifierSchema` / `ProductIdentifierDto` (`type`, `value`, `scopeKey`, `productId`, `variantId?`, `originalFormat?`, `sourceId?`, `evidenceId?`).

- [x] **1.4 — Add `@buywise/dtos/catalog` request/response schemas & wire export**
  - Add `CreateBrandSchema`, `UpdateBrandSchema`, `CreateCategorySchema`, `UpdateCategorySchema`, `CreateSpecDefinitionSchema`, `UpdateSpecDefinitionSchema`, `CreateProductSchema`, `UpdateProductSchema`, `ProductRedirectDto` (`{ redirectTo: string }`), `CreateProductVariantSchema`, `UpdateProductVariantSchema`, `MergeEntitySchema` (`{ intoId: ObjectIdStringSchema }`), `CreateProductIdentifierSchema`, `DeleteProductIdentifierSchema`, and list query schemas.
  - Wire `"./catalog"` export in `packages/dtos/package.json`. Verify `pnpm --filter @buywise/dtos typecheck`.

---

## Group 2: Infra Auth & HTTP Updates (`apps/api/src/infra/`)

- [x] **2.1 — Add `@Roles()` decorator and `RolesGuard`**
  - Update `apps/api/src/infra/auth/auth.decorators.ts` with `ROLES_KEY` and `@Roles(...roles: UserRole[])`.
  - Create `apps/api/src/infra/auth/roles.guard.ts`: checks `request.authSession?.user.role` (supporting comma-joined Better Auth roles; `'admin'` satisfies `'editor'` routes). Throws `UnauthorizedException` if unauthenticated, `ForbiddenException` if insufficient role.
  - Register `RolesGuard` in `InfraModule` via `APP_GUARD` (after `AuthGuard`) and export it.

- [x] **2.2 — Map `422 Unprocessable Entity` in `HttpExceptionFilter`**
  - Update `STATUS_TO_ERROR_CODE` in `apps/api/src/infra/http/http-exception.filter.ts` to map `HttpStatus.UNPROCESSABLE_ENTITY` → `ErrorCode.VALIDATION_ERROR`.

---

## Group 3: `AdminModule` (`apps/api/src/modules/admin/`)

- [x] **3.1 — `adminAuditLog` schema, mapper, repository**
  - `repositories/admin-audit-log.schema.ts`: matches `DATA_MODEL.md` §4.31 (`actorUserId`, `action`, `targetType`, `targetId`, `summary`, `before?`, `after?`, `ip?`, `createdAt`; no `updatedAt`; indexes `{ targetType: 1, targetId: 1, createdAt: -1 }` and `{ actorUserId: 1, createdAt: -1 }`).
  - `repositories/admin-audit-log.mapper.ts`: `toDto(doc): AdminAuditLogDto` (no `ObjectId` or `Date` leaked).
  - `repositories/admin-audit-log.repository.ts`: `create(input, session?)`, `findMany(query)` (cursor pagination ordered by `createdAt` desc, `_id` desc tiebreaker). No `update` or `delete` methods.

- [x] **3.2 — `AdminAuditLogService`, `AdminController`, `AdminModule`**
  - `domain/admin-audit-log.service.ts`: `record(entry, session?)` and `list(query)`.
  - `admin.controller.ts`: `GET /v1/admin/audit` (`@Roles('admin')`, `@Query({ schema: AuditLogQuerySchema })`).
  - `admin.module.ts`: imports `InfraModule` + `MongooseModule.forFeature([...])`, exports `AdminAuditLogService`. Register `AdminModule` in `AppModule`.

---

## Group 4: `CatalogModule` Schemas, Repositories & Mappers (`apps/api/src/modules/catalog/repositories/`)

- [x] **4.1 — `shared.schema.ts` & `brand` repository**
  - `shared.schema.ts`: Mongoose sub-schemas for `Image`, `SpecValue`, `ResolvedSpec`.
  - `brand.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.1 fields & indexes (`{ slug: 1 }` unique, `{ normalizedName: 1 }`, `{ aliases: 1 }`). Atomic `findOneAndUpdate`, catch `11000` → `BrandSlugConflictError`.

- [x] **4.2 — `category` repository**
  - `category.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.2 fields & indexes (`{ slug: 1 }` unique, `{ parentId: 1 }`, `{ ancestorIds: 1 }`, `{ path: 1 }`). Supports updating `isLeaf`, `ancestorIds`, `depth`, `path` with `ClientSession`.

- [x] **4.3 — `specDefinition` repository**
  - `spec-definition.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.3 fields & indexes (`{ categoryId: 1, key: 1 }` unique, `{ categoryId: 1, displayOrder: 1 }`). `findByCategoryWithAncestors(categoryId, ancestorIds)` merges global (`null`) + ancestors + category (most specific wins on `key`).

- [x] **4.4 — `product` repository**
  - `product.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.4 fields & indexes (`{ slug: 1 }` unique, `{ brandId: 1, normalizedName: 1 }`, `{ categoryId: 1, status: 1 }`, `{ searchText: 'text' }`, `{ 'specs.key': 1, 'specs.valueNumber': 1 }`, `{ status: 1, 'refresh.state': 1 }`). Supports `findByIdOrSlug`, `setMerged(id, intoId, session)`, `incrementVariantCount`.

- [x] **4.5 — `productVariant` repository**
  - `product-variant.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.5 fields & indexes (`{ productId: 1, variantKey: 1 }` unique, `{ productId: 1, status: 1 }`). Catch `11000` → `VariantKeyConflictError`. Supports `repointProduct(fromProductId, toProductId, session)` and `setMerged(id, intoId, session)`.

- [x] **4.6 — `productIdentifier` repository**
  - `product-identifier.{schema,mapper,repository}.ts`: `DATA_MODEL.md` §4.6 fields & indexes (`{ type: 1, value: 1, scopeKey: 1 }` unique, `{ productId: 1 }`, `{ variantId: 1 }`). Catch `11000` → `IdentifierConflictError`. Supports `repointProduct`, `repointVariant`, `deleteById`.

---

## Group 5: Catalog Errors & Domain Service

- [x] **5.1 — `catalog.errors.ts`**
  Define `DomainError` subclasses using `ErrorCode` from `@buywise/dtos`:
  - `BrandSlugConflictError` (`ErrorCode.CONFLICT`, `HttpStatus.CONFLICT`)
  - `BrandSlugImmutableError` (`ErrorCode.VALIDATION_ERROR`, `HttpStatus.UNPROCESSABLE_ENTITY`)
  - `CategoryNotLeafError` (`ErrorCode.VALIDATION_ERROR`, `HttpStatus.UNPROCESSABLE_ENTITY`)
  - `VariantKeyConflictError` (`ErrorCode.CONFLICT`, `HttpStatus.CONFLICT`)
  - `IdentifierConflictError` (`ErrorCode.CONFLICT`, `HttpStatus.CONFLICT`)
  - `CatalogEntityNotFoundError` (`ErrorCode.NOT_FOUND`, `HttpStatus.NOT_FOUND`)

- [x] **5.2 — `catalog.domain.ts` — brands, categories, specDefinitions**
  - Brand create/update (enforce slug immutability, compute `normalizedName`, log `CATALOG_EDIT`).
  - Category create/update inside `withTransaction()` (compute `ancestorIds`, `depth`, `path`, update parent `isLeaf: false`).
  - SpecDefinition create/update and inherited lookup (`getSpecDefinitions(categoryId)`).

- [x] **5.3 — `catalog.domain.ts` — products, variants, identifiers**
  - Product create inside `withTransaction()` (validate `category.isLeaf === true`, create default `"default"` variant if none supplied, set `defaultVariantId` and `variantCount: 1`, compute `normalizedName` + `searchText`).
  - Product read by `idOrSlug`: if `status === 'MERGED'`, resolve target slug and return `{ redirectTo: '/p/<targetSlug>' }`.
  - Variant create/update: normalize options, derive canonical sorted `variantKey`, update product `variantCount`.
  - Identifier add/remove: normalize GTIN-14 / uppercase others, compute `scopeKey`.

- [x] **5.4 — `catalog.domain.ts` — atomic product & variant merge**
  - `mergeProducts(sourceId, intoId, actorUserId)` inside `withTransaction()`: validate both exist & aren't already merged, repoint `productVariant` and `productIdentifier` docs, mark source `MERGED` with `mergedIntoId`, write `PRODUCT_MERGE` via `AdminAuditLogService`.
  - `mergeVariants(sourceId, intoId, actorUserId)` inside `withTransaction()`: validate both belong to same product, repoint `productIdentifier` docs, mark source `MERGED` with `mergedIntoId`, write `VARIANT_MERGE` via `AdminAuditLogService`.

---

## Group 6: Controller, Module Wiring & Web Route Constants

- [x] **6.1 — `catalog.controller.ts` — optional-auth read endpoints (`API_SPEC.md` §3–4)**
  Wire with `@OptionalAuth()`:
  - `GET /v1/brands`, `GET /v1/brands/:slug`
  - `GET /v1/categories`, `GET /v1/categories/:slug`
  - `GET /v1/spec-definitions`
  - `GET /v1/products/:idOrSlug`
  - `GET /v1/products/:id/variants`

- [x] **6.2 — `catalog.controller.ts` — editor-gated admin endpoints (`API_SPEC.md` §8)**
  Wire with `@Roles('editor')`:
  - `POST /v1/admin/brands`, `PATCH /v1/admin/brands/:id`
  - `POST /v1/admin/categories`, `PATCH /v1/admin/categories/:id`
  - `POST /v1/admin/spec-definitions`, `PATCH /v1/admin/spec-definitions/:id`
  - `POST /v1/admin/products`, `PATCH /v1/admin/products/:id`
  - `POST /v1/admin/products/:id/merge` (`@HttpCode(200)`)
  - `POST /v1/admin/products/:id/variants`, `PATCH /v1/admin/variants/:id`
  - `POST /v1/admin/variants/:id/merge` (`@HttpCode(200)`)
  - `POST /v1/admin/products/:id/identifiers`, `DELETE /v1/admin/products/:id/identifiers` (`@HttpCode(204)`)

- [x] **6.3 — `catalog.module.ts`, `AppModule` wiring & boilerplate cleanup**
  Import `InfraModule`, `AdminModule`, and `MongooseModule.forFeature([...])`. Export `CatalogDomain` and repositories needed by downstream modules. Register `CatalogModule` in `AppModule`.
  Remove `AppController` and `AppService` from `AppModule` and delete `apps/api/src/app.controller.ts`, `apps/api/src/app.service.ts`, `apps/api/src/app.controller.spec.ts`, and `apps/api/test/app.e2e-spec.ts`.

- [x] **6.4 — Update `apps/web/constants/api-routes.ts`**
  Add `BRANDS`, `BRAND_BY_SLUG`, `CATEGORY_BY_SLUG`, `SPEC_DEFINITIONS`, `PRODUCT_VARIANTS`, and admin catalog/audit route constants matching `API_SPEC.md`.

---

## Group 7: Seed Fixtures & Runner (`apps/api/src/seed/`)

- [x] **7.1 — Fixture JSON files (`apps/api/src/seed/fixtures/`)**
  - `brands.json` (10+ brands: Samsung, Apple, Sony, Bose, Dell, HP, Lenovo, OnePlus, Google, Jabra).
  - `categories.json` (Electronics → Smartphones, Electronics → Laptops, Electronics → Audio → TWS & Headphones, with `variantOptionKeys` & `defaultComparisonKeys`).
  - `spec-definitions.json` (valid `SpecDefinition` fields: `group`, `valueType`, `unitDimension`, `canonicalUnit`, `allowedUnits`, `direction`).
  - `smartphones.json` (≥5 products with variants), `laptops.json` (≥5 products with variants), `tws-audio.json` (≥5 products with variants).

- [x] **7.2 — `seed.runner.ts`**
  Idempotent CLI script (`node --experimental-strip-types src/seed/seed.runner.ts`) validating fixtures with Zod, upserting by natural key (`slug` / `{ categoryId, key }` / `{ productId, variantKey }`), and adding `"seed": "node --experimental-strip-types src/seed/seed.runner.ts"` to `apps/api/package.json`.

---

## Group 8: Unit Tests (`__tests__/*.spec.ts`)

- [x] **8.1 — `modules/admin/__tests__/admin-audit-log.service.spec.ts`**
  Verify `record()` delegates to repository with session and `list()` returns cursor-paginated entries.

- [x] **8.2 — `modules/catalog/__tests__/catalog.domain.spec.ts`**
  Verify slug conflict, slug immutability, leaf-only category enforcement, variantKey normalization & conflict, product/variant merge atomicity + audit log creation, and `MERGED` redirect resolution using `vi.fn()` mocks.

- [x] **8.3 — `modules/catalog/__tests__/catalog.controller.spec.ts`**
  Verify optional-auth reads, editor/admin role guard enforcement (401/403/200), `@HttpCode(200)` on merges, and `@HttpCode(204)` on identifier delete.

---

## Group 9: Verification

- [x] **9.1 — `pnpm typecheck` passes with zero errors**
- [x] **9.2 — `pnpm lint` passes with zero warnings**
- [x] **9.3 — `pnpm test` passes (all existing + new admin/catalog tests)**
- [x] **9.4 — `pnpm build` succeeds for all workspaces**
- [x] **9.5 — Seed runner executes idempotently against MongoDB replica set**
- [x] **9.6 — Update `PLAN.md` Phase 1 checkboxes**
