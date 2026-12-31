# system/job-queue-and-health Specification

## Purpose

Provide MongoDB-backed background job queuing with atomic lease claiming, retry backoff, and 30-day TTL retention alongside `/internal/jobs/tick` execution and `/health` and `/ready` system probes.

## Requirements

### Requirement: Atomic MongoDB job lease queue with exponential backoff
The system SHALL store queued work in the `job` collection with unique partial `dedupeKey` (`isLive: true`), 30-day TTL on `expiresAt`, and atomic `findOneAndUpdate` claiming (`status = "QUEUED"`, `runAt <= now`) that sets `RUNNING` and `lockedUntil`.

#### Scenario: Duplicate live job dedupes via dedupeKey
- **WHEN** a caller enqueues a job with a `dedupeKey` while an active `QUEUED` or `RUNNING` (`isLive: true`) job already holds that key
- **THEN** the system returns the existing live job without creating a duplicate row

#### Scenario: Failed job retries with backoff and dead-letters after maxAttempts
- **WHEN** a running job fails with `attempts < maxAttempts`
- **THEN** its `status` returns to `QUEUED` with `runAt = now + 2^attempts * 30s` and cleared lease; once `attempts >= maxAttempts`, `status` becomes `DEAD` and `isLive` becomes `false`

#### Scenario: Expired worker lease is recoverable
- **WHEN** a `RUNNING` job's `lockedUntil` timestamp has passed due to a worker timeout or crash
- **THEN** the claimer reclaims expired leases back to `QUEUED` (or `DEAD` if `attempts >= maxAttempts`) on subsequent ticks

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

### Requirement: Serverless background jobs have bounded runtime execution

The system SHALL keep accepted background work registered with the active runtime until completion or a safe execution deadline, and SHALL persist a truthful job outcome before the invocation can terminate.

#### Scenario: Background work continues after an accepted response

- **WHEN** an API request returns while its accepted job is still running
- **THEN** the runtime continues tracking the job within its execution limit and the durable job record remains the source of truth

#### Scenario: Job reaches its execution deadline

- **WHEN** a background job cannot safely finish within the remaining invocation budget
- **THEN** the system persists a retryable or terminal failure outcome and does not mark the job complete

### Requirement: Persisted jobs are recovered only by an invoked worker

The system SHALL process due and expired jobs only when a fast path or explicit worker tick is invoked; storing a job in MongoDB alone SHALL NOT be represented as autonomous execution or recovery.

#### Scenario: Retryable job is waiting without a worker invocation

- **WHEN** a retryable job becomes due and no worker or tick invocation occurs
- **THEN** the job remains durably queued and is not reported as automatically retried

#### Scenario: Explicit tick reclaims an expired lease

- **WHEN** `/internal/jobs/tick` is invoked after a job lease expires
- **THEN** the tick can reclaim the job according to its persisted attempt count and existing backoff rules

### Requirement: Public health and readiness endpoints
The system SHALL expose `@Public()` `GET /health` (liveness, no database call) and `GET /ready` (readiness, verifying MongoDB connectivity via database ping) endpoints in `SystemModule`.

#### Scenario: Liveness check succeeds without database access
- **WHEN** a client requests `GET /health`
- **THEN** the API returns `200 OK` without querying MongoDB

#### Scenario: Readiness check verifies MongoDB connection
- **WHEN** a client requests `GET /ready` while MongoDB responds to ping and shutdown is not in progress
- **THEN** the API returns `200 OK`; if the database ping fails or `BeforeApplicationShutdown` has fired, it returns `503 Service Unavailable`
