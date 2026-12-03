# ingestion/sources-and-runs Specification

## Purpose
Manage external data source adapters, automated health degradation/recovery, and 30-day TTL ingestion run audit logs with admin visibility and control.

## Requirements

### Requirement: Source registry and health lifecycle
The system SHALL store one `source` record per unique `key` with domain, allowed countries, ingestion method, capabilities, per-subject trust weights (`0..1`), crawl/storage policy (`storeFullText`, `maxExcerptChars`, `imageRights`), affiliate configuration, and health counters.

#### Scenario: Automatic degradation and recovery
- **WHEN** consecutive ingestion failures for a `source` reach the configured failure threshold
- **THEN** the system transitions `source.status` to `DEGRADED`, and transitions it back to `ACTIVE` upon a subsequent successful run

#### Scenario: Admin source management
- **WHEN** an `admin` user calls `GET /v1/admin/sources`, `POST /v1/admin/sources`, `PATCH /v1/admin/sources/:id`, or `POST /v1/admin/sources/:id/disable`
- **THEN** the system persists the change, writes an `AdminAuditLog` entry (`SOURCE_CREATE`, `SOURCE_UPDATE`, or `SOURCE_DISABLE`), and rejects non-admin users with `403`

### Requirement: Ingestion run audit trail with 30-day retention
The system SHALL record `ingestionRun` entries per run (`sourceId`, `kind`, `trigger`, `target`, `status`, `counts`, capped `errors` array up to 20 items, `durationMs`, and `expiresAt` TTL of 30 days) and expose `GET /v1/admin/ingestion-runs` to `admin` users with `sourceId` and `status` filtering.

#### Scenario: Filtering ingestion runs
- **WHEN** an `admin` user queries `GET /v1/admin/ingestion-runs` with `sourceId` or `status`
- **THEN** the system returns cursor-paginated `ingestionRun` records ordered newest-first

### Requirement: Admin manual source ingestion trigger
The system SHALL expose `POST /v1/admin/sources/:id/run` restricted to `admin` users to enqueue an immediate ingestion job (`trigger: "MANUAL"`) for an active or degraded source, returning `202 Accepted`.

#### Scenario: Admin triggers manual run for active source
- **WHEN** an `admin` user sends `POST /v1/admin/sources/:id/run` with optional target query or URL
- **THEN** the system enqueues a `job` entry referencing `sourceId` and returns `202 Accepted` with `{ jobId }`

#### Scenario: Triggering run for disabled source is rejected
- **WHEN** an `admin` user sends `POST /v1/admin/sources/:id/run` for a `DISABLED` source
- **THEN** the API responds with `422 Unprocessable Entity` (`VALIDATION_ERROR`) without enqueuing a job

### Requirement: Price-aggregator source classification and monetization disclosure
The `source` registry SHALL classify list/blog price aggregators (such as MobileDokan and bdstall) as `SourceType: PRICE_AGGREGATOR` with lower default price trust than live retailer pages, and SHALL record `monetization` (`NONE | AFFILIATE | SPONSORED | UNKNOWN`) on every source.

#### Scenario: Discovered affiliate review site records monetization
- **WHEN** an ingested review page carries an affiliate disclosure (e.g. Amazon Associates)
- **THEN** `source.monetization` is persisted as `AFFILIATE` and surfaced on report citations
