# Spec Delta

## MODIFIED Requirements

### Requirement: Internal tick cron endpoint guarded by internal secret
The system SHALL expose `POST /internal/jobs/tick` guarded by
`InternalSecretGuard` (`x-internal-secret` or a matching Vercel schedule
Bearer credential backed by `INTERNAL_JOB_SECRET`) to claim and execute due
`job` rows (including `ROLLUP_PRICES`, `REFRESH_LISTING`, `RESEARCH_STAGE`,
and alert work) and reap stale `RUNNING` research sessions within a 35-second
per-tick budget. Production SHALL trigger this route every 15 minutes through
a static UTC Vercel schedule. Each run SHALL emit privacy-safe start, finish,
duration, work, retry, skip, outcome, and request-ID telemetry.

#### Scenario: Unauthorized tick request is rejected
- **WHEN** a caller sends `POST /internal/jobs/tick` without valid internal
  authentication
- **THEN** the API returns `401` or `403` and claims zero jobs

#### Scenario: Valid tick request processes due jobs within budget
- **WHEN** the 15-minute Vercel schedule or an authenticated manual caller
  invokes `POST /internal/jobs/tick`
- **THEN** the handler claims and executes due jobs until the queue empties or
  the tick time budget is reached and returns processed and failure counts

#### Scenario: Tick recovers stalled work and reaps timed-out sessions
- **WHEN** `/internal/jobs/tick` runs while stalled or due queue work exists
- **THEN** the handler reclaims expired leases, reaps timed-out `RUNNING`
  sessions, and dispatches due jobs according to their existing backoff

#### Scenario: Tick recovers stalled RESEARCH_STAGE jobs and reaps timed-out sessions
- **WHEN** `/internal/jobs/tick` runs while a `RESEARCH_STAGE` job or stale
  `RUNNING` research session exists
- **THEN** the handler reaps timed-out `RUNNING` sessions to `FAILED` and
  dispatches due `RESEARCH_STAGE` jobs to resume or finalize the session

#### Scenario: Tick run has no available work
- **WHEN** no expired leases, stale sessions, or due jobs are available
- **THEN** the handler succeeds with zero work counts and records a
  privacy-safe no-work outcome

#### Scenario: Tick run has partial or failed work
- **WHEN** some claimed jobs succeed and other claimed jobs fail or hit the
  budget
- **THEN** the handler returns successful and failed counts and records
  per-run outcome and retry information without logging secret or job payload
  content
