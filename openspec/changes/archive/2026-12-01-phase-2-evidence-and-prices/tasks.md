# Tasks: Phase 2 — Evidence System & Prices

## 1. Shared DTOs (`packages/dtos`) & Infra Auth Guard

- [x] 1.1 Add Phase 2 enums to `packages/dtos/src/enums.ts` (`SourceType`, `SourceStatus`, `SourceCapability`, `IngestionMethod`, `SellerType`, `Availability`, `ListingStatus`, `MatchResult`, `MatchState`, `MatchMethod`, `ListingFlag`, `FlagSeverity`, `WarrantyProvider`, `PriceStatus`, `EvidenceSubject`, `ClaimKind`, `EvidenceStatus`, `ExtractionMethod`, `RunKind`, `RunTrigger`, `RunStatus`, `IngestionErrorCode`) and verify `@buywise/dtos` builds with `pnpm --filter @buywise/dtos build`.
- [x] 1.2 Expand `packages/dtos/src/evidence/` and create `packages/dtos/src/sources/`, `packages/dtos/src/listings/`, and `packages/dtos/src/prices/` with entity, query, and mutation Zod schemas + inferred types; wire subpath exports in `packages/dtos/package.json` and verify `pnpm --filter @buywise/dtos typecheck && pnpm --filter @buywise/dtos build`.
- [x] 1.3 Add `InternalSecretGuard` in `apps/api/src/infra/auth/internal-secret.guard.ts` using `crypto.timingSafeEqual` against `INTERNAL_JOB_SECRET` (401 missing / 403 mismatch), add unit tests in `apps/api/src/infra/auth/__tests__/internal-secret.guard.spec.ts`, and verify with `pnpm --filter api test`.

## 2. Sources & Ingestion Runs (`apps/api/src/modules/ingestion/`)

- [x] 2.1 Add `repositories/source/{source.schema,source.mapper,source.repository}.ts` and `repositories/ingestion-run/{ingestion-run.schema,ingestion-run.mapper,ingestion-run.repository}.ts` (30-day TTL index on `expiresAt`, unique `source.key`, capped `errors.max(20)`). Verify `pnpm --filter api typecheck`.
- [x] 2.2 Implement `SourcesDomain` (auto `DEGRADED` on failure threshold, `ACTIVE` recovery on success, admin audit logging) and `SourcesAdminController` (`GET/POST/PATCH /v1/admin/sources`, `POST /v1/admin/sources/:id/disable`, `GET /v1/admin/ingestion-runs` gated to `@Roles('admin')`), update `IngestionModule`, add `__tests__/sources.domain.spec.ts`, and verify `pnpm --filter api test`.

## 3. Evidence & Spec Resolution (`apps/api/src/modules/evidence/`)

- [x] 3.1 Add `ProductRepository.updateResolvedSpecs` and `ProductVariantRepository.updateResolvedSpecs` in `catalog` module (`Atomic $set` for resolved `specs`), and verify `pnpm --filter api typecheck`.
- [x] 3.2 Implement `repositories/evidence/{evidence.schema,evidence.mapper,evidence.repository}.ts` (`dedupeKey` upsert updating `observedAt`, `SUPERSEDED` transition on changed value, `RETRACTED` status update). Verify `pnpm --filter api typecheck`.
- [x] 3.3 Implement `EvidenceDomain` (deterministic `VERIFIED` / `SINGLE_SOURCE` / `CONFLICTING` / `UNVERIFIED` spec resolution + `retractEvidence` with `AdminAuditLogService`), `EvidenceController` (`GET /v1/products/:id/specs`, `GET /v1/products/:id/evidence`, `POST /v1/admin/evidence/:id/retract`), `EvidenceModule`, and unit tests in `__tests__/evidence.domain.spec.ts`; verify `pnpm --filter api test`.

## 4. Prices, Anomaly Detection & Daily Rollup (`apps/api/src/modules/prices/`)

- [x] 4.1 Implement `repositories/price-observation/`, `repositories/price-daily/`, and `repositories/variant-price-summary/` (standard collection with 12-month TTL on `observedAt`, unique daily & summary indexes). Verify `pnpm --filter api typecheck`.
- [x] 4.2 Implement `PricesDomain` (write-on-change observation recording, `PRICE_PARSE_ANOMALY` 2-check confirmation, `UNUSUALLY_LOW_PRICE` / `UNUSUALLY_HIGH_PRICE` warnings, `priceDaily` rollup, `variantPriceSummary` with `PriceStatus` gated to `historyDays >= 14 && offerCount >= 2`), `PricesController` (`GET /v1/products/:id/price-summary`, `GET /v1/products/:id/price-history`), `PricesModule`, and unit tests in `__tests__/prices.domain.spec.ts`; verify `pnpm --filter api test`.

## 5. Sellers, Listings & Internal Daily Job (`apps/api/src/modules/listings/` + `AppModule`)

- [x] 5.1 Implement `repositories/seller/` and `repositories/listing/` (`listingKey` unique index, country/condition/price indexes, partial `NEEDS_REVIEW` index). Verify `pnpm --filter api typecheck`.
- [x] 5.2 Implement `ListingsDomain` (canonical URL stripping, `savingsVsNewMinor` against `NEW` `variantPriceSummary`, affiliate-aware `resolveOutboundUrl` with `http(s)` check, editor `match`/`reject`/`block`/`unblock` with `AdminAuditLogService`), `ListingsController` (`GET /v1/products/:id/listings`, `GET /v1/out/:listingId`, `GET/POST /v1/admin/listings*`), `ListingsModule`, and `__tests__/listings.domain.spec.ts`; verify `pnpm --filter api test`.
- [x] 5.3 Implement `InternalJobsController` (`POST /internal/jobs/daily` guarded by `@Public()` + `@UseGuards(InternalSecretGuard)`) orchestrating `priceDaily` rollup and `variantPriceSummary` recomputation across active variants, register new modules in `AppModule`, update `apps/web/constants/api-routes.ts`, and verify with `__tests__/internal-jobs.controller.spec.ts`.

## 6. Workspace Verification & Plan Sync

- [x] 6.1 Run `pnpm typecheck && pnpm lint && pnpm test && pnpm build` across the entire monorepo and confirm zero errors or warnings.
- [x] 6.2 Update `PLAN.md` Phase 2 checkboxes for completed modules.
