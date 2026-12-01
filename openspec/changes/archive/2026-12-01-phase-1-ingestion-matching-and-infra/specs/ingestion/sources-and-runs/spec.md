# Spec Delta

## ADDED Requirements

### Requirement: Admin manual source ingestion trigger
The system SHALL expose `POST /v1/admin/sources/:id/run` restricted to `admin` users to enqueue an immediate ingestion job (`trigger: "MANUAL"`) for an active or degraded source, returning `202 Accepted`.

#### Scenario: Admin triggers manual run for active source
- **WHEN** an `admin` user sends `POST /v1/admin/sources/:id/run` with optional target query or URL
- **THEN** the system enqueues a `job` entry referencing `sourceId` and returns `202 Accepted` with `{ jobId }`

#### Scenario: Triggering run for disabled source is rejected
- **WHEN** an `admin` user sends `POST /v1/admin/sources/:id/run` for a `DISABLED` source
- **THEN** the API responds with `422 Unprocessable Entity` (`VALIDATION_ERROR`) without enqueuing a job
