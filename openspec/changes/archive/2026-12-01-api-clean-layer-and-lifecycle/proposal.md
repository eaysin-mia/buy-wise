# Proposal

## Why

In `apps/api/src/modules/*`, `domain/*.domain.ts` currently mixes pure business rules (`matching.rules.ts`, `price-analytics.ts`, `spec-resolver.ts`, `catalog.normalizers.ts`) with Mongoose transactions (`ClientSession`), NestJS DI/HTTP status codes, cross-module raw repositories, and external HTTP calls. Introducing a dedicated `application/` orchestration layer, making `domain/` strictly pure TypeScript, keeping `repositories/` module-private, and tightening database/HTTP lifecycle wiring eliminates framework/ORM leakage and dual connection pools across the backend.

## What Changes

- **Separate Pure `domain/` from Orchestrating `application/` in Every Feature Module:**
  - Keep `modules/<module>/domain/` 100% pure TypeScript (`*.rules.ts`, `price-analytics.ts`, `spec-resolver.ts`, `catalog.normalizers.ts`, `*.errors.ts`) with zero `@nestjs/*`, `mongoose`, `ClientSession`, or `fetch` imports.
  - Replace framework-coupled `DomainError` subclasses in modules with a framework-free `AppDomainError` (`code: ErrorCode`, `kind: AppErrorKind`, `message`, optional `retryAfterSeconds`) in `infra/errors/app-domain.error.ts`, mapped deterministically in `HttpExceptionFilter` without losing distinct upstream statuses (`429`, `502`, `503`, `422`).
  - Introduce `modules/<module>/application/` as the sole layer combining DB (`repositories/`), pure `domain/` rules, and external ports:
    - Cohesive modules use `application/<module>.service.ts` (`AdminAuditLogService`, `AiService`, `EvidenceService`, `SourcesService`, `ListingsService`, `PricesService`).
    - Complex multi-workflow modules (`catalog`, `matching`) use focused `application/*.use-case.ts` / `application/*.service.ts` collaborators (`CatalogService` + `MergeCatalogUseCase`, `EntityMatchingService`, `IngestUrlUseCase`, `ResolveProductUseCase`, `RefreshProductUseCase`).
  - Keep `repositories/` module-private: export `application/` services/use-cases (and `LlmPort` / `SearchPort`) from each `@Module`, never raw Mongoose repository classes.
- **Eliminate `mongoose.ClientSession` Leakage Across Boundaries:**
  - Replace exposed `ClientSession` in `TransactionService` (`apps/api/src/infra/database/transaction.service.ts`) with an opaque `TransactionContext` passed through `application/` and unwrapped to `ClientSession` exclusively inside `repositories/`.
- **Database, HTTP Lifecycle & CLI Seed Cleanup:**
  - Share Mongoose's single connection pool (`connection.getClient()` via `@InjectConnection()`) for Better Auth `AUTH_INSTANCE` instead of opening a second `AUTH_MONGO_CLIENT` pool.
  - Add `requestIdMiddleware` (`apps/api/src/infra/http/request-id.middleware.ts`) to propagate `x-request-id` across incoming requests, response headers, and `HttpExceptionFilter` error logs.
  - Consolidate `/api/auth/*splat` native Better Auth mounting and post-auth JSON/urlencoded body parsers inside `configureApp()` (`apps/api/src/infra/http/configure-app.ts`), leaving `main.ts` minimal and ensuring tests can mirror production middleware cleanly.
  - Give `apps/api/src/seed/seed.runner.ts` a lightweight `SeedModule` (excluding `ObserveModule`, HTTP controllers, and unused feature modules) calling `CatalogService` instead of raw repositories.
  - Support `TransactionContext` batch recording in `EvidenceService.recordSpecEvidenceBatch()` so `IngestUrlUseCase` commits seller, listing, price observation, and extracted spec evidence atomically in one transaction.
- **DTO Package Hygiene, Build Ordering & Full-App Architecture Guardrails:**
  - Clean up `@buywise/dtos` (`packages/dtos`) without breaking wire contracts: move `CountryCodeSchema`/`CurrencyCodeSchema` primitives from `enums.ts` to `primitives.ts` (preserving root exports), expose `EmbeddingSchema` alongside `EmbeddingDtoSchema` (`ai/embedding.dto.ts`), bound uncapped AI arrays with `.max(...)` and export missing `z.infer` sub-schema types across `ai/*.dto.ts`, re-export `ResolveInputType`/`ResolveProduct*` in `@buywise/dtos/matching` alongside `@buywise/dtos/catalog`, and document explicit `@buywise/dtos/sources` ↔ `modules/ingestion` mapping plus `AuthSessionSchema`'s `string | Date` rationale.
  - Fix `turbo.json` (`typecheck.dependsOn: ["^build"]` and `build.outputs` including `dist/**`) and align `packages/dtos/package.json` compiled-package export types (`./src/*.ts` types / `./dist/*.js` default, no wildcard `./*`) per Turborepo compiled-package best practices so stale `dist/*.d.ts` files never mask type errors.
  - Add a lightweight programmatic architecture test (`apps/api/src/__tests__/architecture-boundaries.spec.ts`) checking both `apps/api/src/` 4-layer boundaries and workspace leaf invariants across `packages/dtos/src`, `packages/ui/src`, and `apps/web` under `pnpm test`.
  - Sync `AGENTS.md`, `docs/ARCHITECTURE.md`, and `PLAN.md` with the complete **Full-App Architecture Matrix** (monorepo package DAG, Type Placement & DTO Lifecycle, Web feature data flow, Backend 4-layer rule, Full-App File Responsibility & Strict Import Allow/Forbid matrices, and Anti-Architecture guardrails, fixing the `PaginationQuerySchema` → `CursorPaginationQuerySchema` typo in `AGENTS.md`).

## Capabilities

### New Capabilities

<!-- No standalone new capability paths needed; existing infrastructure and evidence specs capture the behavioral deltas. -->

### Modified Capabilities

- `api-typed-infra`: Add `x-request-id` middleware correlation & error logging, unify Better Auth + Mongoose onto a single `MongoClient` pool, and translate framework-free `AppDomainError` instances via `ErrorCode` + semantic `AppErrorKind` inside `HttpExceptionFilter`.
- `evidence/evidence-and-specs`: Support transactional batch recording (`recordSpecEvidenceBatch` with opaque `TransactionContext`) so URL ingestion writes and spec resolution commit atomically alongside listing and price observation updates.

## Impact

- **Backend (`apps/api/src/`):** Refactors `infra/` (`database/`, `http/`, `auth/`, `infra.module.ts`), `main.ts`, `app.module.ts`, `seed/seed.runner.ts`, `system/`, all feature modules (`admin`, `ai`, `catalog`, `evidence`, `ingestion`, `listings`, `matching`, `prices`), and all `apps/api/src/**/__tests__/*.spec.ts`. Zero breaking HTTP route, status code, or wire contract changes.
- **DTOs & Build Config (`packages/dtos/`, `turbo.json`):** Non-breaking DTO schema/type hygiene and Turborepo task/export alignment so `pnpm typecheck` and `pnpm test` always resolve fresh `@buywise/dtos` types.
- **Documentation (`AGENTS.md`, `docs/ARCHITECTURE.md`, `PLAN.md`):** Documents the full-app monorepo rules, `@buywise/dtos` type placement/subpaths, strict 4-layer backend convention (`controller` -> `application/` -> pure `domain/` + module-private `repositories/`), `TransactionContext`, and updated lifecycle rules.
