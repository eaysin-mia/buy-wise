# Proposal

## Why

BuyWise already has protected `tick` and `daily` internal job handlers and a
MongoDB-backed lease queue, but production has no configured scheduler.
Consequently, due queue work and daily price rollups depend on manual or
external invocation and can stall without a reliable trigger.

## What Changes

- Configure named static Vercel schedules for `POST /internal/jobs/tick` every
  15 minutes and `POST /internal/jobs/daily` once daily at 03:00 UTC.
- Preserve the existing MongoDB queue, job leases, backoff, and internal secret
  guard; do not replace them with Redis, BullMQ, timers, or a new queue service.
- Keep route authentication compatible with both manual `x-internal-secret`
  calls and Vercel path-schedule authentication, with no secret or schedule
  value printed in logs.
- Improve scheduled-run observability for start, finish, duration, work
  counts, retries, skipped work, outcome, request ID, and privacy-safe fields.
- Add focused tests for schedule shape, secret handling, tick/daily outcomes,
  no-work cases, partial failures, and storage-skipped daily work.
- Document local, Preview, production, manual, pause, rerun, retry, and
  monitoring behavior.

## Capabilities

### New Capabilities

- `system/scheduled-job-operations`: Static production scheduling and
  operational observability for protected MongoDB-backed background jobs.

### Modified Capabilities

- `system/job-queue-and-health`: The existing tick job gains a first-class
  15-minute Vercel trigger and scheduled-run metrics while retaining its
  internal-secret and 35-second work budget requirements.
- `commerce/pricing-and-history`: The existing daily internal rollup gains a
  first-class 03:00 UTC Vercel trigger while retaining storage-ceiling skip
  behavior and internal authentication.
- `system`: Internal operational runs gain privacy-safe structured
  start/finish/outcome observability and explicit scheduled authentication
  behavior.

## Impact

- Configuration: `vercel.json`
- API: `apps/api/src/system/internal-jobs.controller.ts`,
  `apps/api/src/infra/auth/internal-secret.guard.ts`, and focused system tests
- DTOs: only if operational result metrics require a shared wire shape
- Documentation: `docs/ARCHITECTURE.md`, `docs/ENV_REFERENCE.md`, and/or a
  focused scheduler operations section
- Deployment: `INTERNAL_JOB_SECRET` or the existing Vercel schedule-compatible
  authentication secret must be configured for the API service; no public
  web-relay route or third-party queue is introduced
