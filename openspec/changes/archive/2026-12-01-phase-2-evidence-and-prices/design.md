# Design: Phase 2 — Evidence System & Prices

## Context

Phase 1 established `InfraModule` (Mongoose, `withTransaction`, `SafeFetcher`, `AuthGuard`, `RolesGuard`), `AdminModule` (`AdminAuditLogService`), and `CatalogModule` (`Brand`, `Category`, `SpecDefinition`, `Product`, `ProductVariant`, `ProductIdentifier` repositories and `CatalogDomain`). Phase 2 builds the evidence, seller/listing, pricing, and source/ingestion-run modules on top of those foundations without circular module dependencies.

## Goals / Non-Goals

**Goals:**
- Strict one-way module dependency graph:
  - `InfraModule` → `AdminModule` → `CatalogModule` → `EvidenceModule`
  - `IngestionModule` (sources & runs) imports `InfraModule` + `AdminModule`
  - `ListingsModule` imports `InfraModule`, `AdminModule`, `CatalogModule`, `IngestionModule`, `PricesModule` (or `PricesModule` imports `ListingsModule` — see Decision 1 below to prevent cycles)
- Atlas Free M0 safe collections: `priceObservation` is a standard collection with a 12-month TTL index on `observedAt` (`expireAfterSeconds: 31536000`), and `ingestionRun` has a 30-day TTL index on `expiresAt`.
- Consistent `apps/api` conventions: entity subfolders under `repositories/`, `#infra/*` and `#modules/*` subpath aliases, `StandardSchemaValidationPipe` with Zod DTOs from `@buywise/dtos/*`, and unit tests in `__tests__/*.spec.ts`.

**Non-Goals:**
- Reviews, community posts, issue clusters, `productInsight`, `productRelationship`, `warrantyTerm`, `ownershipCostItem`, and user alerts/notifications (covered in subsequent Phase 2/3 changes to keep this change focused and reviewable).
- UI components in `apps/web` (Phase 4; only `apps/web/constants/api-routes.ts` is updated here).

## Decisions

1. **Acyclic Dependency Between `ListingsModule` and `PricesModule`:**
   - `PricesModule` owns `PriceObservationRepository`, `PriceDailyRepository`, `VariantPriceSummaryRepository`, `PricesDomain`, and `InternalJobsController` (`POST /internal/jobs/daily`).
   - `PricesModule` does **not** import `ListingsModule`. Instead, `PricesDomain.recordObservation()` accepts a minimal `ListingPriceInput` DTO/snapshot from `ListingsDomain` (or a shared pure function/domain call), and `PricesDomain.runDailyRollup()` reads `listing` / `priceObservation` data cleanly or `ListingsModule` imports `PricesModule` so `ListingsDomain` calls `PricesDomain.evaluateAndRecordPrice(...)` when a listing price is observed, and `ListingsController` reads `VariantPriceSummaryRepository` (via `PricesModule` export) to compute `savingsVsNewMinor` on non-`NEW` listings.
   - For `POST /internal/jobs/daily`, `PricesDomain.runDailyRollup()` queries active `IN_STOCK`/`LOW_STOCK` `NEW` listings via a read-only `ListingReadRepository` or `ListingsModule` imports `PricesModule` and `DailyJobsController` lives in a thin `JobsModule` (or `PricesModule` injects a read-only listing query token) — **cleanest choice**: `PricesModule` registers `ListingDocument` read-only model or `ListingsModule` exports `ListingRepository` and `PricesModule` imports `ListingsModule`, while `ListingsDomain` does NOT inject `PricesDomain` (an ingestion/refresh orchestrator or `PricesDomain.ingestListingPrice()` coordinates both). Actually, even simpler:
     - `PricesModule` is a pure leaf over `InfraModule` + `CatalogModule` (reads `ProductVariantRepository` for variant list, owns `priceObservation`, `priceDaily`, `variantPriceSummary`).
     - `ListingsModule` imports `InfraModule`, `AdminModule`, `CatalogModule`, `IngestionModule`, and `PricesModule` — so `ListingsDomain` can call `PricesDomain.evaluatePriceObservation(...)` and `PricesDomain.getNewLowestByVariant(...)` directly with zero cycles!
     - `DailyJobsController` (`POST /internal/jobs/daily`) lives in `PricesModule` (or `ListingsModule` / `JobsModule`); if `PricesDomain.runDailyRollup()` needs active listings, `ListingsModule` exports `ListingRepository` and a dedicated `InternalJobsModule` (or `IngestionModule`) imports `PricesModule` + `ListingsModule` to orchestrate daily rollups. That keeps every module strictly acyclic.

2. **Internal Job Authentication (`InternalSecretGuard`):**
   - `POST /internal/jobs/*` routes are marked `@Public()` (bypassing Better Auth user session) and guarded by `@UseGuards(InternalSecretGuard)`, which compares `x-internal-secret` against `ConfigService.get('INTERNAL_JOB_SECRET', { infer: true })` using `crypto.timingSafeEqual` (returning `401` if missing or `403` if mismatched). Never exposed via `apps/web` rewrites.

3. **Spec Resolution (`EvidenceDomain`):**
   - Groups `ACTIVE` `SPECIFICATION` evidence for a `(productId, variantId?, subjectKey)` by normalized value (or rounded numeric value within `0.5%` tolerance) and source.
   - `VERIFIED`: `>= 2` distinct non-AI sources agree on the same value, OR a `MANUFACTURER` `SOURCE_CLAIM` agrees with an `INDEPENDENT_MEASUREMENT`.
   - `SINGLE_SOURCE`: exactly `1` non-AI source (`SOURCE_CLAIM` or `INDEPENDENT_MEASUREMENT`).
   - `CONFLICTING`: distinct non-AI sources disagree; retains both best `claimed` (`SOURCE_CLAIM`) and best `measured` (`INDEPENDENT_MEASUREMENT`) values.
   - `UNVERIFIED`: only `AI_DERIVED`, `USER_OPINION`, or `COMMUNITY_OPINION` evidence exists.
   - Writes resolved `specs` back to `product` (via `ProductRepository.updateResolvedSpecs`) or `productVariant` (via `ProductVariantRepository.updateResolvedSpecs`) inside `withTransaction()` on evidence upsert/retract.

4. **Parse-Anomaly 2-Check Confirmation:**
   - When `PRICE_PARSE_ANOMALY` triggers (`priceMinor <= 0`, `< 20%` of baseline, or `> 500%` of baseline), store `priceObservation` with `isOutlier: true, outlierReason: 'PRICE_PARSE_ANOMALY'`, attach `PRICE_PARSE_ANOMALY` flag to `listing.flags`, and leave `listing.current.priceMinor` unchanged.
   - On the next observation for the same listing, look up the most recent `priceObservation`: if it was `PRICE_PARSE_ANOMALY` and the new `priceMinor` is within `±2%` of that anomalous price (and `> 0`), accept it as real, update `listing.current`, write a normal `priceObservation` (`isOutlier: false`), and clear the `PRICE_PARSE_ANOMALY` flag.

## Risks / Trade-offs

- **Atlas M0 0.5 GB Storage Budget** → Write-on-change `priceObservation` + 12-month TTL + 30-day `ingestionRun` TTL + `max 20` errors per run prevents unbounded growth.
- **Better Auth + Mongoose Transactions** → External HTTP/fetch calls (if any) must always happen *before* `withTransaction()` so Atlas M0 connections are never held open during I/O.
