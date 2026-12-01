# Design

## Context

See `proposal.md` for scope and `docs/ARCHITECTURE.md` / `docs/DATA_MODEL.md` for baseline system conventions. Currently in the repository:
- `SafeFetcher` (`apps/api/src/infra/safe-fetcher.service.ts`) validates protocol, private/loopback IPs, `allowedHosts`, timeout (`10s`), and `2 MB` body cap, but does not enforce `robots.txt` or per-domain `rateLimitPerMinute`.
- `IngestionModule` owns `Source`, `IngestionRun`, `SearchPort` (`TavilySearchProvider`), and `SourcesAdminController`. `ListingsModule` depends on `IngestionModule` (`SourceRepository`).
- `SystemModule` currently exposes only `POST /internal/jobs/daily`; `/internal/jobs/tick`, `/health`, `/ready`, the `job` collection, `RateLimitGuard`, `MatchingModule`, and ingestion URL parsing do not exist yet.

## Goals / Non-Goals

**Goals:**
- Follow the exact module boundaries in `docs/ARCHITECTURE.md` (`infra`, `ingestion`, `matching`, `system` — no speculative `PipelineModule`) with a strictly acyclic module DAG and zero `forwardRef()`.
- Follow NestJS 12 ESM, `APP_GUARD`, Express 5 routing, strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), and `AGENTS.md` repository mapper boundaries — zero `ObjectId` or `Date` leaks, zero `as unknown as` / `as any` / `!` in production or test code, and zero legacy/compatibility shims.
- Implement MongoDB-backed atomic lease claiming (`job`) and atomic rate-limit counters (`apiRateLimit`) compatible with MongoDB 8.0 / Atlas Free M0 without Redis or in-memory `@nestjs/throttler`.

**Non-Goals:**
- `research` module (`researchSession`, `researchMessage`, `researchReport`), `reviews`, `insights`, and Playwright/headless browser crawling (Phase 3+).
- Cross-source product web discovery loops (`tick` executes queued `REFRESH_LISTING`, `ROLLUP_PRICES`, `RECOMPUTE_SUMMARY`, and manual source/URL ingestion jobs; AI research stages belong to Phase 3).
- Checkout/coupon scraping or storing raw HTML in object storage (only SHA-256 `contentHash` metadata is recorded).
- Adding `@nestjs/terminus` or `@nestjs/throttler`: a lean `HealthController` using Mongoose `@InjectConnection()` and Mongo-backed `RateLimitGuard` satisfy all requirements with zero Redis/dependency bloat.

## Decisions

### 1. Canonical Acyclic Module Topology (No Speculative `PipelineModule`, Zero `forwardRef`)
`ListingsModule` already imports `IngestionModule` (`SourceRepository`), `PricesModule`, and `CatalogModule`. In `docs/ARCHITECTURE.md` §5, `matching` explicitly owns entity resolution (PRD §3.3) and writing `listing.match` and `productIdentifier`.
- **Decision:**
  - Keep `IngestionModule` (`modules/ingestion/`) as a foundational data-acquisition module owning `Source`, `IngestionRun`, `Job`, `SearchPort`, `JsonLdProductParser`, `SourcesPublicController` (`GET /v1/sources`), and `SourcesAdminController` (including `POST /v1/admin/sources/:id/run`, which enqueues a `Job` directly via `JobRepository`).
  - Place `MatchingModule` (`modules/matching/`) cleanly *above* `[InfraModule, AdminModule, CatalogModule, IngestionModule, ListingsModule, PricesModule, EvidenceModule]`:
    ```text
    SystemModule ──▶ MatchingModule ──▶ { ListingsModule, PricesModule, EvidenceModule, IngestionModule, CatalogModule }
                                                                └──────────────▶ IngestionModule / CatalogModule
    ```
  - `MatchingModule` owns pure `MatchingRules`, `MatchingDomain` (entity resolution, URL/feed offer ingestion orchestration -> `Listing`/`Seller`/`PriceObservation`/`Evidence` writes, and dispatching tick jobs), and `ProductResolveController` (`POST /v1/products/resolve`, `POST /v1/products/:id/refresh`).
  - `SystemModule` imports `[InfraModule, IngestionModule, ListingsModule, MatchingModule]` to expose `HealthController` (`GET /health`, `GET /ready`) and `InternalJobsController` (`POST /internal/jobs/daily`, `POST /internal/jobs/tick`).
- **Alternative considered:** Adding an extra `modules/pipeline/` module or using `forwardRef()` between `IngestionModule` and `ListingsModule`. Rejected to avoid speculative modules outside `docs/ARCHITECTURE.md` and circular dependencies.

### 2. NestJS 12, Express 5 & Strict TypeScript Guardrails
- **Express 5 route order & query parsing:** Declare static `@Post('resolve')` before `@Post(':id/refresh')` in `ProductResolveController` (`nestjs-feature`), set explicit `@HttpCode(HttpStatus.ACCEPTED)` (202) on async action `POST`s (`resolve`, `refresh`, `sources/:id/run`) and `@HttpCode(HttpStatus.OK)` (200) on `POST /internal/jobs/tick`, and add `app.set('query parser', 'extended')` in `configureApp()` (`apps/api/src/infra/http/configure-app.ts`).
- **Global guard registration order & module placement:** Place `ConfigModule.forRoot` and `MongooseModule.forRootAsync` once in `AppModule`, isolate rate-limiting primitives (`rate-limit.{decorators,schema,service,guard}.ts`) under `apps/api/src/infra/rate-limit/`, register `RateLimitGuard` in `InfraModule.providers` as `RateLimitGuard` + `{ provide: APP_GUARD, useExisting: RateLimitGuard }` **after** `AuthGuard` and `RolesGuard`, NEVER `useClass` (so integration tests can `.overrideProvider(RateLimitGuard)` cleanly), and read `@RateLimit()` / `@SkipRateLimit()` metadata with `reflector.getAllAndOverride(..., [context.getHandler(), context.getClass()])`.
- **AuthGuard authoritative checks & Better Auth security:** Bypass `cookieCache` (`disableCookieCache: true`) on `@Roles(...)` routes, enforce active `banned` rejection (`403`), and configure `admin` roles (`user`, `editor`, `admin`) via dedicated tree-shakeable Better Auth plugin subpaths.
- **ESM & DI metadata safety:** Never use `import type` for injected NestJS classes; use value imports on injected services and `import type` only for plain interfaces/Express types (`Request`/`Response`). Never read `process.env` outside `apps/api/src/infra/env.ts`. Never retain legacy compatibility aliases; also refactor remaining pre-existing `as unknown as` casts in `apps/api/src/` test specs to typed factories/stubs so the API test suite has zero unsafe assertions.

### 3. `SafeFetcher` `robots.txt` & Per-Domain Rate Limiting
- **Decision:** Extend `SafeFetchOptions` with opt-in `respectsRobotsTxt?: boolean` (default `false` for explicit API endpoint adapters like `TavilySearchProvider`, set `true` when `source.policy.respectsRobotsTxt` is enabled) and `rateLimitPerMinute?: number` (per-hostname sliding/fixed 60s window inside `SafeFetcher`).
  - Fetch `robots.txt` once per origin through `SafeFetcher.fetch()` with `respectsRobotsTxt: false` (preventing recursion) and cache parsed `Disallow`/`Allow` directives in a bounded in-memory TTL Map (15 min TTL, max 500 origins). Treat HTTP `404` on `robots.txt` as allow per RFC 9309, and treat `5xx`/network errors conservatively as disallow for `respectsRobotsTxt: true` sources.

### 4. Schema.org JSON-LD Parsing & Currency Minor Units
- **Decision:** Implement pure HTML `<script type="application/ld+json">` extraction + Zod validation (`ParsedPageOfferSchema` in `@buywise/dtos/sources`) supporting single objects, arrays, and `@graph` arrays for `schema.org/Product` and `Offer`/`AggregateOffer`.
  - Add ISO 4217 exponent lookup (`getCurrencyExponent`, `toMinorUnits`) in `@buywise/dtos` (`money.dto.ts`: `BDT: 2`, `USD: 2`, `EUR: 2`, `GBP: 2`, `JPY: 0`, `KWD: 3`, default `2`) so decimal price strings/numbers convert deterministically via `Math.round` into integer minor units.
  - Strip tracking parameters (`stripTrackingParams`) and verify the URL host belongs to an active registered `source.domain` before any fetch in `POST /v1/products/resolve`.

### 5. Deterministic Entity Matching (`modules/matching/`)
- **Decision:** Keep pure classification in `MatchingRules` and DB resolution in `MatchingDomain`:
  1. Reject accessories/spare parts early (`ACCESSORY_OR_PART` keyword/category guard when matching primary device categories).
  2. Identifier pass: normalize `GTIN` (zero-padded 14 digits) / `MPN` / `MODEL_NUMBER` / `SKU` and look up `productIdentifier` via `findByScopedValue()`. Flag brand/model contradictions as `NEEDS_REVIEW` + `SPEC_MISMATCH`.
  3. Heuristic fallback pass: normalized brand + name/model token match and variant option comparison (`variantKey`).
  4. Bundle & condition classification: detect bundle keywords -> `BUNDLE`, non-new offers -> `REFURBISHED_OR_USED` + `USED_OR_REFURBISHED`, and set `AUTO_ACCEPTED`, `NEEDS_REVIEW`, or `UNMATCHED` with `candidateVariantIds`.

### 6. MongoDB `job` Queue, Dedicated `apiRateLimit` Collection & Health Probes
- **Job queue (`job` collection):** Schema per `DATA_MODEL.md` §4.32 (`type`, `payload`, `status`, `isLive`, `runAt`, `attempts`, `maxAttempts`, `lockedBy`, `lockedUntil`, `dedupeKey`, `lastError`, `expiresAt` 30-day TTL), with unique partial `{ dedupeKey: 1 }` (`isLive: true`), `{ status: 1, runAt: 1 }`, `{ lockedUntil: 1 }`, `{ expiresAt: 1 }`. Atomic `findOneAndUpdate` reclaims expired `RUNNING` leases first, then claims `QUEUED` jobs; `POST /internal/jobs/tick` loops within a `35_000ms` budget.
- **Rate limiting (`apiRateLimit` collection):** Keep Better Auth's internal `rateLimit` collection untouched (`AGENTS.md` DB rule) by storing API rate-limit buckets in `apiRateLimit` (`bucketKey` unique, `expiresAt` TTL index). `RateLimitGuard` executes atomic `findOneAndUpdate` counters after `AuthGuard` sets `request.authSession`.
- **Health & readiness probes:** `HealthController` (`@Public()`, `@SkipRateLimit()`, implementing `BeforeApplicationShutdown`) serves `GET /health` with zero DB calls and `GET /ready` via `connection.db.admin().ping()` (`503` if disconnected or shutting down).

## Risks / Trade-offs

- **In-memory per-domain rate limit in `SafeFetcher` resets on Cloud Run cold start** -> Acceptable for single-instance burst control (`rateLimitPerMinute`), while API route quotas persist in MongoDB `apiRateLimit`.
- **Separate `apiRateLimit` collection instead of sharing Better Auth's `rateLimit`** -> Protects Better Auth's auto-managed schema/indexes (`AGENTS.md`) while keeping all `/v1/*` counters TTL-cleaned.
- **`robots.txt` check adds 1 HTTP request per newly visited origin** -> Mitigated by bounded 15-minute in-memory cache and `respectsRobotsTxt: false` opt-out for API clients like Tavily.
