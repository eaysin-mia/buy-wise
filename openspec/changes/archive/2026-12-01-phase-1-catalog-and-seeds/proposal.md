# Proposal

## Why

BuyWise has no product catalog; without brands, categories, products, and variants, nothing can be searched, ingested, or priced. This change establishes the foundational catalog data layer — Mongoose schemas, `CatalogModule` CRUD/merge endpoints, `AdminModule` audit logging, and reproducible seed fixtures for Smartphones, Laptops, and TWS/Audio — unblocking every downstream phase (evidence, prices, ingestion entity matching, AI research).

## What Changes

- **Shared DTO primitives & enums** in `@buywise/dtos`:
  - Root primitives (`packages/dtos/src/`): `SlugSchema`, `ObjectIdStringSchema`, `CursorPaginationQuerySchema`, `CursorPaginatedResponseSchema`, plus `DATA_MODEL.md` §3 enums (`RecordStatus`, `LifecycleStage`, `DatePrecision`, `RefreshState`, `ImageRights`, `IdentifierType`, `SpecValueType`, `SpecDirection`, `SpecResolutionStatus`, `UnitDimension`, `AdminAction`, `AuditTargetType`, `UserRole`).
  - New subpath exports `@buywise/dtos/catalog` and `@buywise/dtos/admin`: Zod schemas and inferred DTO types for `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`, `adminAuditLog`, and all API request/response envelopes.
- **Role-based authorization in `apps/api/src/infra/auth/`**:
  - `@Roles(...roles: UserRole[])` decorator and `RolesGuard` supporting Better Auth lowercase roles (`"user" | "editor" | "admin"`), where `"admin"` satisfies `"editor"` routes.
- **New `AdminModule`** in `apps/api/src/modules/admin/` owning `adminAuditLog` (`AdminAuditLogRepository`, `AdminAuditLogService`, `GET /v1/admin/audit`).
- **New `CatalogModule`** in `apps/api/src/modules/catalog/` owning `brand`, `category`, `specDefinition`, `product`, `productVariant`, and `productIdentifier`:
  - `@OptionalAuth()` read endpoints matching `API_SPEC.md` §3–4 (`/v1/brands`, `/v1/categories`, `/v1/spec-definitions`, `/v1/products/:idOrSlug`, `/v1/products/:id/variants`).
  - `editor`-gated admin CRUD & merge endpoints matching `API_SPEC.md` §8 (`/v1/admin/brands`, `/v1/admin/categories`, `/v1/admin/spec-definitions`, `/v1/admin/products`, `/v1/admin/products/:id/merge`, `/v1/admin/products/:id/variants`, `/v1/admin/variants/:id`, `/v1/admin/variants/:id/merge`, `/v1/admin/products/:id/identifiers`).
- **New seed runner** in `apps/api/src/seed/` with JSON fixture files for Smartphones (≥5 models), Laptops (≥5 models), and TWS & Headphones/Audio (≥5 models).
- **Cleanup & boilerplate removal (no backward compatibility)**:
  - Remove unused NestJS CLI "Hello World!" boilerplate (`app.controller.ts`, `app.service.ts`, `app.controller.spec.ts`, `test/app.e2e-spec.ts`) and unregister them from `AppModule`.
  - Replace unused offset-based `PaginationQuerySchema` in `packages/dtos/src/pagination.dto.ts` directly with cursor-based pagination (`CursorPaginationQuerySchema`, `createCursorPaginatedSchema`) per `API_SPEC.md` §1.

## Capabilities

### New Capabilities

- `catalog/product-catalog`: Brands, hierarchical categories, specDefinitions, products, productVariants, productIdentifiers, and seed fixtures — the authoritative catalog data layer. Covers slug uniqueness, leaf-only product attachment, spec inheritance, variant deduplication, GTIN-14 normalization, and atomic product/variant merge.
- `catalog/admin-audit-log`: Immutable, append-only audit trail (`adminAuditLog` in `AdminModule`) recording catalog merges, catalog edits, manual rematches, evidence retractions, source changes, and user moderation actions.

### Modified Capabilities

- `shared-dto-contracts`: Adds `SlugSchema`, `ObjectIdStringSchema`, cursor pagination schemas, catalog/admin `DATA_MODEL.md` enums, and the `@buywise/dtos/catalog` and `@buywise/dtos/admin` subpath exports.

## Impact

- **`packages/dtos`**: Updated `enums.ts`, `pagination.dto.ts`; new `src/catalog/` and `src/admin/` directories and `./catalog`, `./admin` subpath exports in `package.json`.
- **`apps/api`**: Updated `infra/auth/` (`@Roles`, `RolesGuard`) and `infra/http/http-exception.filter.ts` (`422` mapping); new `modules/admin/` and `modules/catalog/` modules; new `seed/` fixtures and runner; `AppModule` imports `AdminModule` and `CatalogModule`.
- **`apps/web`**: `constants/api-routes.ts` updated with catalog and admin route constants matching `API_SPEC.md` (UI deferred to Phase 4).
- **Dependencies**: No new npm packages required.
