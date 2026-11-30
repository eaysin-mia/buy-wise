# Design

## Context

BuyWise's `apps/api` runs NestJS 12 ESM with `InfraModule` (Mongoose, ConfigService, SafeFetcher, `AuthGuard`, `TransactionService`, `HttpExceptionFilter`), `AiModule`, and `IngestionModule`. `packages/dtos` currently exports root primitives plus `./auth`, `./ai`, `./evidence`, `./research`. `apps/api/src/infra/auth/` has `@Public()`, `@OptionalAuth()`, and `@Session()`, but no role guard yet.

Constraints from `AGENTS.md` and `docs/ARCHITECTURE.md`:
- No `index.ts` barrels inside `apps/api/src/modules/*`.
- No `@Global()` on feature modules.
- `ObjectId` and `Date` must never leak outside `repositories/*.mapper.ts`.
- `#infra/*` and `#modules/*` subpath aliases for deep imports in `apps/api`.
- Tests live in `modules/<module>/__tests__/*.spec.ts` only.
- Zod-first: `packages/dtos` schemas defined before repositories or controllers.
- `API_SPEC.md` §1: cursor-based pagination (`?limit=20&cursor=<opaque>`, `{ items, nextCursor }`), `StandardSchemaValidationPipe` globally registered in `configureApp()`.

## Goals / Non-Goals

**Goals:**
- Root primitives (`SlugSchema`, `ObjectIdStringSchema`, cursor pagination, `DATA_MODEL.md` §3 enums) in `@buywise/dtos`, plus `@buywise/dtos/catalog` and `@buywise/dtos/admin` subpaths.
- `@Roles(...roles)` + `RolesGuard` in `infra/auth/` supporting Better Auth lowercase roles (`"user" | "editor" | "admin"`).
- `AdminModule` owning `adminAuditLog` (`AdminAuditLogRepository`, `AdminAuditLogService`, `AdminController` for `GET /v1/admin/audit`).
- `CatalogModule` owning `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`, exposing `API_SPEC.md`-compliant public/optional read endpoints and `editor`-gated admin CRUD/merge endpoints.
- Idempotent seed runner (`node --experimental-strip-types src/seed/seed.runner.ts`) with JSON fixtures for Smartphones (≥5), Laptops (≥5), and TWS & Audio (≥5).

**Non-Goals:**
- Frontend catalog UI (Phase 4).
- Phase 2 collections (`listing`, `evidence`, `savedProduct`, `priceAlert`) — product merge in Phase 1 repoints `productVariant` and `productIdentifier` only; Phase 2 will extend merge hooks when those collections exist.
- Full-text / Atlas Search tuning beyond the `product.searchText` text index.

## Decisions

### 1. Separate `AdminModule` (audit log) and `CatalogModule` (6 catalog collections)
**Decision:** Follow `docs/ARCHITECTURE.md` §5: `AdminModule` owns `adminAuditLog` and exports `AdminAuditLogService`; `CatalogModule` imports `AdminModule` (and `InfraModule`) and owns `brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`.
**Rationale:** Avoids refactoring `adminAuditLog` out of `catalog` in Phase 2 when `sources`, `listings`, `evidence`, and user moderation also write audit logs. Zero circular dependency (`CatalogModule -> AdminModule`, never reverse).

### 2. Lowercase `UserRole` + `@Roles()` / `RolesGuard` in `infra/auth/`
**Decision:** Define `UserRoleSchema = z.enum(['user', 'editor', 'admin'])` in `@buywise/dtos`, add `@Roles(...roles: UserRole[])` and `RolesGuard` in `apps/api/src/infra/auth/`. Treat `'admin'` as satisfying `'editor'` routes (`API_SPEC.md` §1).
**Rationale:** Matches Better Auth `admin` plugin's lowercase role convention (`DATA_MODEL.md` §1.4 & §3). Registered via `APP_GUARD` in `InfraModule` right after `AuthGuard` (so `request.authSession` is already populated).

### 3. `variantKey` derived deterministically at write time
**Decision:** Normalize option values (e.g., `512GB` / `512 GB` / `0.5TB` → `512gb`), sort options alphabetically by `key`, serialize as `key=value|...` (or `"default"` when empty), and enforce uniqueness via `{ productId: 1, variantKey: 1 }` unique index.
**Rationale:** O(1) duplicate detection via MongoDB `11000` instead of full variant scans.

### 4. Product & variant merge inside `TransactionService.withTransaction()`
**Decision:** `mergeProducts(sourceId, intoId, actorUserId)` and `mergeVariants(sourceId, intoId, actorUserId)` run inside `this.transactions.withTransaction(async (session) => ...)`, updating dependent `productVariant`/`productIdentifier` docs, setting `status: 'MERGED'` + `mergedIntoId`, and calling `adminAuditLogService.record(..., session)` as the final step.
**Rationale:** Guarantees atomic rollback if any step fails, including audit log insertion.

### 5. Seed runner via Node 22 native TypeScript execution
**Decision:** Run `src/seed/seed.runner.ts` via `node --experimental-strip-types src/seed/seed.runner.ts` (Node `22.12+` is required by `AGENTS.md`).
**Rationale:** `ts-node` is not installed in `apps/api/package.json`; using Node 22 native strip-types avoids adding unnecessary devDependencies.

### 6. Remove NestJS CLI boilerplate and offset pagination
**Decision:** Delete `app.controller.ts`, `app.service.ts`, `app.controller.spec.ts`, and `test/app.e2e-spec.ts` (and unregister from `AppModule`), and replace `PaginationQuerySchema` in `packages/dtos/src/pagination.dto.ts` with `CursorPaginationQuerySchema` + `createCursorPaginatedSchema()`.
**Rationale:** Zero callers exist for either; keeping unused `GET /` "Hello World!" or offset pagination violates `API_SPEC.md` §1 and adds dead code.

## File Layout

```text
packages/dtos/src/
  enums.ts                # Add RecordStatus, LifecycleStage, DatePrecision, RefreshState,
                          # ImageRights, IdentifierType, SpecValueType, SpecDirection,
                          # SpecResolutionStatus, UnitDimension, AdminAction, AuditTargetType, UserRole
  pagination.dto.ts       # Add CursorPaginationQuerySchema, createCursorPaginatedSchema()
  primitives.ts           # SlugSchema, ObjectIdStringSchema (re-exported from index.ts)
  admin/
    admin.dto.ts
    index.ts
  catalog/
    catalog.dto.ts
    index.ts

apps/api/src/infra/auth/
  auth.decorators.ts      # Add @Roles(...roles: UserRole[])
  roles.guard.ts          # RolesGuard checking authSession.user.role

apps/api/src/modules/admin/
  admin.module.ts
  admin.controller.ts     # GET /v1/admin/audit (@Roles('admin'))
  domain/
    admin-audit-log.service.ts
  repositories/
    admin-audit-log.schema.ts
    admin-audit-log.mapper.ts
    admin-audit-log.repository.ts
  __tests__/
    admin-audit-log.service.spec.ts

apps/api/src/modules/catalog/
  catalog.module.ts
  catalog.controller.ts   # OptionalAuth reads + @Roles('editor') admin routes
  catalog.errors.ts       # Typed DomainError subclasses using ErrorCode from @buywise/dtos
  domain/
    catalog.domain.ts
  repositories/
    shared.schema.ts      # Embedded Image, ResolvedSpec, SpecValue sub-schemas
    brand.{schema,mapper,repository}.ts
    category.{schema,mapper,repository}.ts
    spec-definition.{schema,mapper,repository}.ts
    product.{schema,mapper,repository}.ts
    product-variant.{schema,mapper,repository}.ts
    product-identifier.{schema,mapper,repository}.ts
  __tests__/
    catalog.domain.spec.ts
    catalog.controller.spec.ts

apps/api/src/seed/
  seed.runner.ts
  fixtures/
    brands.json
    categories.json
    spec-definitions.json
    smartphones.json
    laptops.json
    tws-audio.json
```

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| `product.specs` / `defaultVariantId` circular creation order | Create `product` first with placeholder `defaultVariantId` or inside a `withTransaction()` that creates `product` + default `productVariant` together and sets `defaultVariantId` + `variantCount: 1`. |
| Category `depth` / `path` / `ancestorIds` drift on parent move | Recompute `ancestorIds`, `depth`, `path`, and parent `isLeaf` inside `withTransaction()` whenever `parentId` is set or changed. |
| M0 transaction size limit on merge | Guard/limit batch size and keep merge strictly to catalog docs (no external HTTP inside transaction). |

## Open Questions

None.
