# Proposal: Phase 2 — Evidence System & Prices

## Why

Phase 1 established the canonical product catalog (`brand`, `category`, `specDefinition`, `product`, `productVariant`, `productIdentifier`) and admin audit log. However, BuyWise cannot yet store verified claims, track seller offers, detect price/parse anomalies, or compute historical price statistics (`priceDaily` and `variantPriceSummary`), which are prerequisites for the Phase 3 AI Evidence Gate and product detail pages.

## What Changes

- **Shared DTOs (`packages/dtos`)**:
  - Add Phase 2 enums to `@buywise/dtos` (`SourceType`, `SourceStatus`, `SourceCapability`, `IngestionMethod`, `SellerType`, `Availability`, `ListingStatus`, `MatchResult`, `MatchState`, `MatchMethod`, `ListingFlag`, `FlagSeverity`, `WarrantyProvider`, `PriceStatus`, `EvidenceSubject`, `ClaimKind`, `EvidenceStatus`, `ExtractionMethod`, `RunKind`, `RunTrigger`, `RunStatus`, `IngestionErrorCode`).
  - Expand `@buywise/dtos/evidence` and add subpath exports `@buywise/dtos/sources`, `@buywise/dtos/listings`, and `@buywise/dtos/prices` with request/response and entity schemas.
- **Sources & Ingestion Runs (`apps/api/src/modules/ingestion/`)**:
  - Add `source` and `ingestionRun` (with 30-day TTL on `expiresAt`) repositories, domain logic (automatic `DEGRADED` threshold & recovery), and admin endpoints (`GET/POST/PATCH /v1/admin/sources`, `POST /v1/admin/sources/:id/disable`, `GET /v1/admin/ingestion-runs`).
- **Evidence & Spec Resolution (`apps/api/src/modules/evidence/`)**:
  - Add `evidence` repository (`dedupeKey` upsert, `SUPERSEDED` chain, `RETRACTED` support) and spec resolution service implementing `VERIFIED` / `SINGLE_SOURCE` / `CONFLICTING` / `UNVERIFIED` rules, writing resolved `specs` back to `product` / `productVariant`.
  - Expose `GET /v1/products/:id/specs`, `GET /v1/products/:id/evidence`, and `POST /v1/admin/evidence/:id/retract`.
- **Sellers & Listings (`apps/api/src/modules/listings/`)**:
  - Add `seller` and `listing` repositories (`listingKey` dedup, condition & price indexes, partial `NEEDS_REVIEW` index) and domain logic (canonical URL stripping, affiliate `GET /v1/out/:listingId` 302 redirect, editor match/reject/block/unblock moderation with `AdminAuditLogService`).
  - Expose `GET /v1/products/:id/listings`, `GET /v1/out/:listingId`, `GET /v1/admin/listings`, and moderation actions (`/match`, `/reject`, `/block`, `/unblock`).
- **Prices, Anomaly Detection & Daily Rollup (`apps/api/src/modules/prices/`)**:
  - Add `priceObservation` (standard Atlas M0 collection with 12-month TTL on `observedAt`, write-on-change only), `priceDaily` (unique per variant/country/currency/condition/date), and `variantPriceSummary` (gated `PriceStatus` ≥ 14 history days & ≥ 2 offers).
  - Implement `PRICE_PARSE_ANOMALY` (with 2-check confirmation), `UNUSUALLY_LOW_PRICE`, and `UNUSUALLY_HIGH_PRICE` detection.
  - Expose `GET /v1/products/:id/price-summary`, `GET /v1/products/:id/price-history`, and `POST /internal/jobs/daily` (protected by `x-internal-secret` via `InternalSecretGuard`) for daily rollups & summary recomputation.
- **Web Route Constants (`apps/web/constants/api-routes.ts`)**:
  - Add Phase 2 public, admin, and internal-free route builders (`PRODUCT_LISTINGS`, `PRODUCT_PRICE_SUMMARY`, `PRODUCT_PRICE_HISTORY`, `PRODUCT_SPECS`, `PRODUCT_EVIDENCE`, `ADMIN_LISTINGS`, `ADMIN_SOURCES`, `ADMIN_INGESTION_RUNS`, `ADMIN_EVIDENCE_RETRACT`).

## Capabilities

### New Capabilities

- `ingestion/sources-and-runs`: Source adapter registry, health degradation/recovery, and 30-day TTL ingestion run audit logs with admin management endpoints.
- `evidence/evidence-and-specs`: Deduplicated evidence store, claim lifecycle (`ACTIVE`/`SUPERSEDED`/`RETRACTED`), and deterministic spec resolution (`VERIFIED`, `SINGLE_SOURCE`, `CONFLICTING`, `UNVERIFIED`).
- `commerce/sellers-and-listings`: Seller profiles, `listingKey`-deduplicated offers, editor match review queue, moderation actions, and affiliate-aware `GET /v1/out/:listingId` redirect.
- `commerce/pricing-and-history`: Write-on-change `priceObservation` with 12-month TTL, parse-anomaly & outlier detection, `priceDaily` rollup, `variantPriceSummary` computation with ≥14-day/≥2-offer `PriceStatus` gating, and `POST /internal/jobs/daily`.

### Modified Capabilities

- `shared-dto-contracts`: Add Phase 2 enums and Zod DTO packages (`sources`, `listings`, `prices`, expanded `evidence`).
- `catalog/product-catalog`: Allow `EvidenceDomain` to update resolved `specs` on `product` and `productVariant` when evidence is added or retracted.

## Impact

- **Packages**: `packages/dtos` (`enums.ts`, `evidence/`, `sources/`, `listings/`, `prices/`, `package.json`).
- **API**: `apps/api/src/modules/{ingestion,evidence,listings,prices}`, `apps/api/src/infra/auth/` (`InternalSecretGuard`), `apps/api/src/app.module.ts`.
- **Web**: `apps/web/constants/api-routes.ts` only (UI components belong to Phase 4).
