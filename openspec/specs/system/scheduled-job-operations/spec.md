# system/scheduled-job-operations Specification

## Purpose

Provides reliable static scheduling and privacy-safe operational observability
for BuyWise's existing MongoDB-backed internal job runs.

## Requirements

### Requirement: Static schedule configuration
The deployment SHALL declare named static schedules for the existing internal
job routes.

#### Scenario: Tick schedule is configured
- **WHEN** Vercel loads the production deployment configuration
- **THEN** the `buywise-tick` schedule is defined for
  `*/15 * * * *` UTC and targets `POST /internal/jobs/tick`

#### Scenario: Daily schedule is configured
- **WHEN** Vercel loads the production deployment configuration
- **THEN** the `buywise-daily` schedule is defined for `0 3 * * *` UTC and
  targets `POST /internal/jobs/daily`

#### Scenario: Schedule state is controlled by environment
- **WHEN** a schedule is deployed to Preview or a custom environment
- **THEN** its enabled state SHALL follow Vercel environment behavior and SHALL
  not be assumed active until explicitly enabled for that environment

### Requirement: Scheduled run authentication
Scheduled and manual operational calls SHALL be denied unless internal
authentication is valid.

#### Scenario: Missing scheduled authentication is rejected
- **WHEN** an internal job route receives no valid internal credential
- **THEN** the API rejects the request and executes no queue or rollup work

#### Scenario: Invalid scheduled authentication is rejected
- **WHEN** an internal job route receives an invalid `x-internal-secret` header
  or invalid Bearer credential
- **THEN** the API rejects the request and executes no queue or rollup work

#### Scenario: Valid internal authentication is accepted
- **WHEN** an internal job route receives the matching `x-internal-secret`
  header or matching Vercel schedule Bearer credential backed by
  `INTERNAL_JOB_SECRET`
- **THEN** the API executes the requested existing job handler

### Requirement: Privacy-safe scheduled run observability
Each scheduled job run SHALL emit structured start and finish telemetry with
duration, work performed, retry count, skipped work, outcome, request ID, and
privacy-safe operational attributes.

#### Scenario: Tick run records work and outcome
- **WHEN** a tick run processes, fails, or skips queue work
- **THEN** telemetry records reclaimed jobs, reaped sessions, processed jobs,
  failed jobs, duration, retry information, outcome, and request ID without
  credentials or user or provider content

#### Scenario: Daily run records work and storage skip
- **WHEN** a daily run processes variants or skips because the storage ceiling
  is reached
- **THEN** telemetry records variants processed, skipped work, duration,
  outcome, and request ID without secrets or personal or provider content

#### Scenario: Sensitive fields are excluded
- **WHEN** a scheduled run is logged or monitored
- **THEN** raw prompts, credentials, search text, provider response bodies,
  user queries, personal identifiers, and secret values SHALL be absent
