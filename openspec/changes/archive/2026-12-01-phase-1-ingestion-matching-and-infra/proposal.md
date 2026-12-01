# Proposal

## Why

BuyWise currently relies on static catalog seed fixtures (`Smartphones`, `Laptops`, `TWS`) and direct admin API calls; it cannot yet safely ingest live product/offer URLs, match extracted seller offers onto canonical products and variants, lease background work in MongoDB, or enforce global API rate limits and health probes. Completing these Phase 1 ingestion, entity-matching, job-queue, and infrastructure guardrails unlocks live URL resolution, manual source runs, and periodic background refreshes before Phase 3 AI research orchestration begins.

## What Changes

- **Harden `SafeFetcher` (`apps/api/src/infra/safe-fetcher.service.ts`)**: Add optional `robots.txt` compliance caching (`respectRobotsTxt`) and per-domain token/sliding-window rate limiting (`rateLimitPerMinute`) driven by `source.policy`, while allowing fixed API adapters (e.g., Tavily) to opt out of `robots.txt` lookups.
- **Implement URL & Feed Ingestion Pipeline (`apps/api/src/modules/ingestion/`)**:
  - Compute SHA-256 `contentHash` page snapshots (no raw HTML persisted).
  - Extract Schema.org `Product` / `Offer` JSON-LD payloads for pasted URLs belonging to active whitelisted `source.domain` hosts.
  - Normalize extracted specs, variants, prices (integer minor units + ISO 4217 currency), and tracking-stripped canonical URLs through Zod boundary schemas.
  - Expose public `GET /v1/sources` (`@OptionalAuth()`), `POST /v1/products/resolve` (`@Session()`), `POST /v1/products/:id/refresh` (`@Session()`, claiming `product.refresh.lockedUntil` lease), and `POST /v1/admin/sources/:id/run` (`@Roles('admin')`, returns `202`).
- **Implement Entity Matching & Ingestion Orchestration (`apps/api/src/modules/matching/`):**
  - Resolve ingested product/offer payloads using `productIdentifier` (GTIN-14, MPN, model number, SKU/marketplace ID), normalized name/brand similarity, and option matching.
  - Classify `MatchResult` (`SAME_PRODUCT`, `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`, `REFURBISHED_OR_USED`, `INSUFFICIENT_INFO`) and `MatchState` (`AUTO_ACCEPTED`, `NEEDS_REVIEW`, `UNMATCHED`), rejecting accessory/spare-part listings (`ACCESSORY_OR_PART`) and attaching `ListingFlag` signals (`SPEC_MISMATCH`, `VARIANT_MISMATCH`, `USED_OR_REFURBISHED`, etc.).
  - Persist matched `listing` + `seller` rows, `priceObservation` on change, `SPECIFICATION` / `IDENTITY` `evidence` rows, and expose `POST /v1/products/resolve` (`@Session()`) and `POST /v1/products/:id/refresh` (`@Session()`, claiming `product.refresh.lockedUntil` lease).
- **Implement MongoDB `job` Queue & System Probes (`apps/api/src/modules/ingestion/`, `apps/api/src/system/`)**:
  - Add `job` Mongoose schema (`status`, `isLive`, `runAt`, `attempts`, `maxAttempts`, `lockedBy`, `lockedUntil`, `dedupeKey`, `expiresAt` 30-day TTL) and atomic lease-claiming service (`findOneAndUpdate` with exponential backoff and `DEAD` terminal state) inside `IngestionModule`.
  - Add `POST /internal/jobs/tick` (protected by `InternalSecretGuard`) to run queued ingestion/refresh jobs within a bounded per-tick time budget, and add `@Public()` `GET /health` and `GET /ready` (MongoDB ping) endpoints in `SystemModule`.
- **Add Mongo-backed `RateLimitGuard` & Test Cast Cleanup (`apps/api/src/infra/`)**: Enforce per-IP and per-user endpoint rate limits on `/v1/*` (`API_SPEC.md` §1) with `429 RATE_LIMIT_EXCEEDED` and `Retry-After` response headers, and eliminate remaining pre-existing `as unknown as` test casts across `apps/api/src/`.

## Capabilities

### New Capabilities

- `ingestion/url-and-feed-pipeline`: Safe URL fetching (`robots.txt` + per-domain rate limit), `contentHash` snapshot hashing, Schema.org `Product` JSON-LD parsing, Zod normalization, public `GET /v1/sources`, `POST /v1/products/resolve`, and `POST /v1/products/:id/refresh`.
- `catalog/entity-matching`: Deterministic product/variant entity matching, bundle and refurbished classification, accessory filtering, confidence-gated `AUTO_ACCEPTED`/`NEEDS_REVIEW`/`UNMATCHED` state assignment, and non-accusatory mismatch flags.
- `system/job-queue-and-health`: MongoDB `job` lease queue (`REFRESH_LISTING`, `ROLLUP_PRICES`, `RECOMPUTE_SUMMARY`, etc.) with exponential backoff, `POST /internal/jobs/tick` (`InternalSecretGuard`), and `@Public()` `/health` + `/ready` probes.

### Modified Capabilities

- `api-typed-infra`: Add Mongo-backed shared `RateLimitGuard` (`APP_GUARD` / opt-out or route metadata) returning `429 RATE_LIMIT_EXCEEDED` with `Retry-After`.
- `ingestion/sources-and-runs`: Add `POST /v1/admin/sources/:id/run` to enqueue manual ingestion jobs and track `ingestionRun` + `source.health` outcomes.
- `shared-dto-contracts`: Add `JobType`, `JobStatus` enums, minor-unit helpers, and DTO contracts under existing `@buywise/dtos/sources`, `@buywise/dtos/catalog`, and new `@buywise/dtos/matching` (without duplicating `@buywise/dtos/ingestion`).

## Impact

- **Packages (`packages/dtos`)**: Updated root `enums.ts` (`JobTypeSchema`, `JobStatusSchema`) and `money.dto.ts` (minor-unit conversion), `@buywise/dtos/sources` (public source, manual run, `Job`, `PageSnapshot`, `ParsedPageOffer`), `@buywise/dtos/catalog` (`ResolveProductSchema`, `ResolveProductResponseSchema`, `ProductRefreshResponseSchema`), and new `@buywise/dtos/matching` subpath.
- **API Infra & System (`apps/api/src/infra/`, `apps/api/src/system/`)**: Updated `SafeFetcher` (`robots.txt` + rate limiting), `configureApp` (`query parser: extended`), `RateLimitGuard` + dedicated `apiRateLimit` TTL collection, `HealthController` (`/health`, `/ready`), and `POST /internal/jobs/tick` in `InternalJobsController`.
- **API Modules (`apps/api/src/modules/`)**: Expanded `modules/ingestion/` (`JsonLdProductParser`, `JobRepository`, `JobsDomain`, `SourcesPublicController`, `SourcesAdminController` `/run` action), new `modules/matching/` (`MatchingModule`, `MatchingDomain`, `MatchingRules`, `ProductResolveController`), and `CatalogModule` (`ProductRepository` refresh lease claiming); cleanup of pre-existing `as unknown as` test casts across `apps/api/src/`.
- **Frontend Constants (`apps/web/constants/api-routes.ts`)**: Add `SOURCES: "/v1/sources"` and `ADMIN_SOURCE_RUN: (id: string) => ...` if missing.
