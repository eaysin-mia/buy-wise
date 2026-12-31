# commerce/pricing-and-history Specification

## Purpose
Record write-on-change price observations with 12-month retention, detect parse anomalies and price outliers, compute daily price rollups and gated variant price summaries, and expose price history and internal cron rollup endpoints.

## Requirements

### Requirement: Write-on-change price observations and anomaly detection
The system SHALL store `priceObservation` documents in a standard collection with a 12-month TTL index on `observedAt` (`expireAfterSeconds: 31536000`) and write a new observation only when `priceMinor`, `listPriceMinor`, `shippingMinor`, or `availability` changes.

#### Scenario: Parse anomaly quarantine with 2-check confirmation
- **WHEN** a new price observation has `priceMinor <= 0`, `< 20%` of baseline, or `> 500%` of baseline
- **THEN** the system stores the `priceObservation` with `isOutlier: true` and `outlierReason: "PRICE_PARSE_ANOMALY"`, flags the listing, and does NOT update `listing.current.priceMinor` unless a consecutive check confirms the same price within `±2%`

#### Scenario: Unusually low or high price warning
- **WHEN** a price passes parse sanity (`>= 20%` of baseline) but is `< 65%` or `> 150%` of the `d90.medianMinor` (or active `NEW` offer median when `offerCount >= 3`)
- **THEN** the system updates `listing.current` and attaches a `WARNING` flag (`UNUSUALLY_LOW_PRICE` or `UNUSUALLY_HIGH_PRICE`) without marking `isOutlier: true`

### Requirement: Daily rollups and gated variant price summaries
The system SHALL compute `priceDaily` (unique per `{ variantId, country, currency, condition, date }`) from non-outlier `ACTIVE` `IN_STOCK`/`LOW_STOCK` listings and recompute `variantPriceSummary` with `status` gated to `INSUFFICIENT_DATA` until `historyDays >= 14` and `offerCount >= 2`.

#### Scenario: Evaluating PriceStatus once gated
- **WHEN** a variant has `historyDays >= 14` and `offerCount >= 2`
- **THEN** `variantPriceSummary.status` is classified as `AT_HISTORICAL_LOW`, `NEAR_LOW`, `TYPICAL`, or `ABOVE_TYPICAL` against `allTime.lowestMinor` and `d90` (or `d30` fallback)

### Requirement: Public price endpoints and internal daily job
The system SHALL expose `GET /v1/products/:id/price-summary` and
`GET /v1/products/:id/price-history` (`range`: `30d` | `90d` | `365d` |
`all`), and `POST /internal/jobs/daily` protected by internal authentication
matching `INTERNAL_JOB_SECRET`. Production SHALL trigger this route once daily
at 03:00 UTC through a static Vercel schedule. The run SHALL emit privacy-safe
start, finish, duration, work, skip, outcome, and request-ID telemetry.

#### Scenario: Unauthorized internal job call is rejected
- **WHEN** a client calls `POST /internal/jobs/daily` without valid internal
  authentication
- **THEN** the system responds with `401` or `403` and executes no rollup

#### Scenario: Scheduled daily run processes variants
- **WHEN** the 03:00 UTC Vercel schedule invokes the daily route and the Atlas
  M0 storage ceiling is not reached
- **THEN** the existing daily price rollup runs and returns the variants
  processed count

#### Scenario: Scheduled daily run skips at the storage ceiling
- **WHEN** the 03:00 UTC Vercel schedule invokes the daily route and the Atlas
  M0 storage ceiling is reached
- **THEN** the existing rollup and ingestion work is skipped and the run
  records a privacy-safe storage-skipped outcome
