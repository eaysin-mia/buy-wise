# Spec Delta

## MODIFIED Requirements

### Requirement: Internal tick cron endpoint guarded by internal secret
The system SHALL expose `POST /internal/jobs/tick` guarded by `InternalSecretGuard` (`x-internal-secret` matching `INTERNAL_JOB_SECRET`) to claim and execute due `job` rows (including `ROLLUP_PRICES`, `REFRESH_LISTING`, and `RESEARCH_STAGE` recovery) and reap stale `RUNNING` research sessions within a 35-second per-tick budget.

#### Scenario: Unauthorized tick request is rejected
- **WHEN** a caller sends `POST /internal/jobs/tick` without a valid `x-internal-secret` header
- **THEN** the API returns `401` or `403` and claims zero jobs

#### Scenario: Valid tick request processes due jobs within budget
- **WHEN** Cloud Scheduler calls `POST /internal/jobs/tick` with the valid `x-internal-secret` header
- **THEN** the handler claims and executes due jobs until the queue empties or the tick time budget is reached and returns processed counts

#### Scenario: Tick recovers stalled RESEARCH_STAGE jobs and reaps timed-out sessions
- **WHEN** `/internal/jobs/tick` runs while a `RESEARCH_STAGE` job or stale `RUNNING` research session exists
- **THEN** the handler reaps timed-out `RUNNING` sessions to `FAILED` and dispatches due `RESEARCH_STAGE` jobs to resume or finalize the session
