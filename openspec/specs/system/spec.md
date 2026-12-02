# system Specification

## Purpose
TBD - created by archiving change phase-5-polish-and-phase-6-hardening. Update Purpose after archive.

## Requirements

### Requirement: Atlas M0 Storage Guard
`apps/api` SHALL expose `GET /v1/admin/storage` (`@Roles('admin')`) returning `StorageStatsResponseDto` (`@buywise/dtos/admin`) from `AdminModule` (`AdminController` → `AdminStorageService` → `AdminStorageRepository`) reporting MongoDB `dataSize`, `indexSize`, `totalBytes`, and `limitBytes` (400 MB), and `POST /internal/jobs/daily` SHALL halt new ingestion when `totalBytes >= 400 MB`.

#### Scenario: Storage ceiling reached during daily job
- **WHEN** `AdminStorageService.isStorageLimitReached()` returns `true` (`totalBytes >= 400 MB`) during `POST /internal/jobs/daily`
- **THEN** `InternalJobsController` logs a warning and skips enqueueing new ingestion runs

### Requirement: Automated Alert Evaluation on Tick Jobs
`SystemModule` (`InternalJobsController`) SHALL invoke `AlertsService.evaluateAlertsForOffer` for updated offers during `POST /internal/jobs/tick` (keeping `PricesModule` and `ListingsModule` free of circular imports with `AlertsModule`), intersecting `priceAlert.channels` with `userPreference.notifications`.

#### Scenario: Matching active alert triggers notification
- **WHEN** an offer is `IN_STOCK` at or below an active `TARGET_PRICE` alert's threshold
- **THEN** a deduplicated `Notification` row is created and `ONCE` alerts transition to `TRIGGERED`

### Requirement: Hardening & Security Verification
`apps/api` SHALL include unit/integration tests for mocked Gemini `429` retry/fallback and ingestion → evidence → research flow, and verify `x-internal-secret` guard, `WEB_ORIGIN` CORS, `next.config.ts` CSP headers, and zero PII in LLM prompts.

#### Scenario: Gemini 429 rate-limit fallback
- **WHEN** the primary Gemini provider returns `429` with `Retry-After`
- **THEN** `LlmRouterService` emits structured warn telemetry and falls back cleanly without leaking vendor errors
