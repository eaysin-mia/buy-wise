# Spec Delta

## MODIFIED Requirements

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
