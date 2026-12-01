# Tasks

## 1. Shared DTOs & Currency Helpers (`packages/dtos`)

- [x] 1.1 Add `JobTypeSchema`, `JobStatusSchema`, and ISO 4217 `getCurrencyExponent(currency)` / `toMinorUnits(amount, currency)` helpers in `@buywise/dtos` (`enums.ts` and `money.dto.ts`); verify `pnpm --filter @buywise/dtos build` compiles cleanly with zero TypeScript errors.
- [x] 1.2 Add `PublicSourceSchema`, `TriggerSourceRunSchema`, `TriggerSourceRunResponseSchema`, `JobSchema`, `PageSnapshotSchema`, and `ParsedPageOfferSchema` in `@buywise/dtos/sources` (no duplicate `@buywise/dtos/ingestion` subpath), plus `ResolveProductSchema`, `ResolveProductResponseSchema`, and `ProductRefreshResponseSchema` in `@buywise/dtos/catalog`; verify `@buywise/dtos` typecheck passes.
- [x] 1.3 Add `@buywise/dtos/matching` subpath export (`MatchCandidateInputSchema`, `EntityMatchDecisionSchema`) in `packages/dtos/package.json`; verify `pnpm --filter @buywise/dtos build && pnpm --filter @buywise/dtos typecheck` succeeds.

## 2. `SafeFetcher`, Express Config & Mongo `RateLimitGuard` (`apps/api/src/infra`)

- [x] 2.1 Add `app.set('query parser', 'extended')` in `apps/api/src/infra/http/configure-app.ts` per `ARCHITECTURE.md` §5; extend `SafeFetcher` in `apps/api/src/infra/safe-fetcher.service.ts` with opt-in `robots.txt` parsing/caching (`respectsRobotsTxt`) and per-domain `rateLimitPerMinute` enforcement while keeping `TavilySearchProvider` configured with `respectsRobotsTxt: false`; verify unit tests in `apps/api/src/infra/__tests__/safe-fetcher.service.spec.ts`.
- [x] 2.2 Implement `RateLimitBucketDocument` (`collection: 'apiRateLimit'`, TTL index on `expiresAt`, untouched Better Auth `rateLimit`), `RateLimitService`, `@RateLimit()` / `@SkipRateLimit()` decorators (`reflector.getAllAndOverride`), and `RateLimitGuard` registered via `{ provide: APP_GUARD, useExisting: RateLimitGuard }` **after** `AuthGuard` and `RolesGuard` in `InfraModule` (sets `Retry-After` header, throws `429 RATE_LIMIT_EXCEEDED`); verify with `Test.createTestingModule` tests in `apps/api/src/infra/auth/__tests__/rate-limit.guard.spec.ts` using zero `as` casts.

## 3. MongoDB `job` Queue & `/health` / `/ready` / `/internal/jobs/tick` (`ingestion`, `system`)

- [x] 3.1 Add `JobDocument` (`collection: 'job'`), `JobMapper`, and `JobRepository` (with `enqueue()`, atomic `claimNextDue()` + `reclaimExpired()`, `complete()`, and `failWithBackoff()` using `2^attempts * 30s` and `DEAD` after `maxAttempts`, plus 30-day `expiresAt` TTL and `{ dedupeKey }` partial unique `{ isLive: true }` index) inside `IngestionModule`; verify with unit tests in `apps/api/src/modules/ingestion/__tests__/job-queue.spec.ts`.
- [x] 3.2 Add lean `HealthController` (`@Public()`, `@SkipRateLimit()`, `GET /health` zero DB calls, `GET /ready` via Mongoose `@InjectConnection()` ping returning `503` on failure) in `apps/api/src/system/health.controller.ts` and `POST /internal/jobs/tick` (`@Public()`, `@SkipRateLimit()`, `@UseGuards(InternalSecretGuard)`, `@HttpCode(HttpStatus.OK)`) in `apps/api/src/system/internal-jobs.controller.ts`; verify with `Test.createTestingModule` tests in `apps/api/src/system/__tests__/health.controller.spec.ts` and `internal-jobs.controller.spec.ts`.

## 4. Schema.org JSON-LD Parser, Public Sources & Manual Run (`apps/api/src/modules/ingestion`)

- [x] 4.1 Implement `computeContentHash(rawText)` and Schema.org `Product` / `Offer` JSON-LD extractor (`apps/api/src/modules/ingestion/parsers/jsonld-product.parser.ts`) validating extracted payloads via Zod (`ParsedPageOfferSchema`), converting prices to integer minor units via `toMinorUnits`, and stripping tracking parameters via `stripTrackingParams`; verify with unit tests for `@graph`, single `Product`, missing offers, and invalid prices in `apps/api/src/modules/ingestion/__tests__/jsonld-product.parser.spec.ts`.
- [x] 4.2 Expose `GET /v1/sources` (`@OptionalAuth()`) via `SourcesPublicController` and add `POST /v1/admin/sources/:id/run` (`@Roles('admin')`, `@HttpCode(HttpStatus.ACCEPTED)`, returning `202 { jobId }`) to `SourcesAdminController` / `SourcesDomain` (rejecting `DISABLED` sources with `422`); verify with `Test.createTestingModule` tests in `apps/api/src/modules/ingestion/__tests__/sources.domain.spec.ts`.
- [x] 4.3 Add `SOURCES` and `ADMIN_SOURCE_RUN` routes to `apps/web/constants/api-routes.ts` and verify `pnpm --filter web typecheck` passes.

## 5. Entity Matching & URL Ingestion Orchestration (`apps/api/src/modules/matching`, `CatalogModule`)

- [x] 5.1 Implement pure matching & normalization rules in `apps/api/src/modules/matching/domain/matching.rules.ts`: accessory/spare-part rejection (`ACCESSORY_OR_PART`), scoped identifier matching (`GTIN`-14, `MPN`, `MODEL_NUMBER`, `SKU`), brand/title contradiction detection (`SPEC_MISMATCH`), bundle detection (`BUNDLE`), condition flags (`USED_OR_REFURBISHED`), and confidence thresholds (`AUTO_ACCEPTED`, `NEEDS_REVIEW`, `UNMATCHED`); verify edge cases in `apps/api/src/modules/matching/__tests__/matching.rules.spec.ts`.
- [x] 5.2 Add atomic `claimRefreshLease(productId, lockDurationMs)` and `releaseRefreshState(productId, state, error?)` methods on `ProductRepository` / `CatalogDomain` (`product.refresh.lockedUntil`); verify lease acquisition vs active-lease reuse in `apps/api/src/modules/catalog/__tests__/catalog.domain.spec.ts`.
- [x] 5.3 Implement `MatchingModule` (`[InfraModule, AdminModule, CatalogModule, IngestionModule, ListingsModule, PricesModule, EvidenceModule]`), `MatchingDomain` (entity resolution + pasted-URL ingestion -> `Seller`/`Listing`/`PriceObservation`/`Evidence` writes + `ingestionRun`/`source.health` tracking + `tick` job execution), and `ProductResolveController` (`@Post('resolve')` declared before `@Post(':id/refresh')`, both `@HttpCode(HttpStatus.ACCEPTED)` returning `202`); verify acyclic DI and behavior with `Test.createTestingModule` tests in `apps/api/src/modules/matching/__tests__/matching.domain.spec.ts`.

## 6. Legacy Cast Cleanup, Verification & Docs Sync

- [x] 6.1 Eliminate pre-existing `as unknown as` test casts in `apps/api/src/` (`tavily.provider.spec.ts`, `catalog.domain.spec.ts`, `catalog.controller.spec.ts`, `admin-audit-log.service.spec.ts`, `http-exception.filter.spec.ts`) using typed factories/stubs so zero `as unknown as` or `as any` casts remain in `apps/api/src/`.
- [x] 6.2 Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test` across all monorepo packages and confirm zero typecheck errors, zero `oxlint` warnings/errors, zero `process.env` leaks outside `infra/env.ts`, zero `ObjectId`/`Date` leaks outside `repositories/`, and all tests passing.
- [x] 6.3 Update `docs/API_SPEC.md`, `docs/DATA_MODEL.md`, `docs/ARCHITECTURE.md`, and `PLAN.md` checkboxes to mark completed Phase 1 ingestion, matching, job queue, rate-limit, and health probe items.

## Workflow follow-up

- Review all updated artifacts (`proposal.md`, `specs/`, `design.md`, `tasks.md`), run `/openspec-apply-change` when ready to implement, and run `/openspec-archive-change` once verified.
