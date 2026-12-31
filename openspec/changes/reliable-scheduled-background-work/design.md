# Design

## Context

BuyWise is deployed as Vercel Services with a NestJS API and Next.js web
service. The API already exposes protected internal job routes and owns the
MongoDB `job` lease queue. Its in-process runtime may scale to zero, so timers
inside NestJS are not a reliable scheduler.

Current Vercel documentation supports static schedules in `vercel.json` with
named `path`, `function`, or queue-topic targets. This change will preserve
the existing HTTP handlers rather than replace the MongoDB queue or introduce
a queue consumer.

## Goals / Non-Goals

**Goals:**
- Trigger `tick` every 10 minutes and `daily` at 03:00 UTC.
- Preserve existing internal authentication and MongoDB job behavior.
- Add privacy-safe scheduled-run metrics and test coverage.
- Document local, Preview, production, manual, pause, rerun, and retry use.

**Non-Goals:**
- Add a browser extension, image search, autonomous agent, Redis, BullMQ, or
  another external queue.
- Change product matching, ingestion, AI, alert, or price business rules except
  where scheduling or observability requires a small integration change.
- Replace the existing route handlers with a private framework function.
- Configure dynamic tenant schedules or one-time application schedules.

## Decisions

### 1. Use named static Vercel `path` schedules

The exact schedule configuration will use current `vercel.json` `schedules`
syntax:

```json
{
  "schedules": {
    "buywise-tick": {
      "schedule": "*/10 * * * *",
      "timezone": "UTC",
      "path": "/internal/jobs/tick",
      "requestMethod": "POST"
    },
    "buywise-daily": {
      "schedule": "0 3 * * *",
      "timezone": "UTC",
      "path": "/internal/jobs/daily",
      "requestMethod": "POST"
    }
  }
}
```

This is the migration-safe target for existing HTTP route handlers. A private
`function` target is preferred for newly created handlers, but adding one
around the existing Vercel Services NestJS entrypoint would require a second
private-function integration and could bypass or duplicate the route layer.
Legacy `crons` entries will not be kept because that would execute both
schedulers.

### 2. Reuse one internal secret across schedule and route auth

Vercel path schedules require `CRON_SECRET` to attach a Bearer credential.
The API will continue to treat `INTERNAL_JOB_SECRET` as the authoritative
project secret and will accept either:
- `x-internal-secret: <INTERNAL_JOB_SECRET>` for direct/manual calls, or
- `Authorization: Bearer <INTERNAL_JOB_SECRET>` for Vercel path schedule calls.

Deployment configuration will set `CRON_SECRET` and `INTERNAL_JOB_SECRET` to
the same secret value. This avoids a second secret path and preserves the
existing guard behavior for direct callers. Missing and mismatched credentials
will remain unauthorized or forbidden and execute no work.

### 3. Add structured metrics without exposing payload content

The controller will obtain `x-request-id`, record monotonic start/finish
times, and log structured fields such as:
- `event`
- `job`
- `requestId`
- `durationMs`
- `outcome`
- `processed`
- `failed`
- `reclaimed`
- `reapedSessions`
- `retryCount`
- `skipped`
- `variantsProcessed`

The shared source result DTOs may gain optional bounded metrics fields. They
will not contain payloads, prompts, URLs, search text, provider bodies,
personal identifiers, or credentials. Existing failure handling remains
MongoDB-backed: failed jobs receive existing backoff and dead-letter behavior;
the run response reports aggregate failed and processed counts.

### 4. Model run outcomes without changing queue semantics

The run outcome will be derived only from aggregate counters:
- `NO_WORK` when no work was claimed or storage work was not entered
- `SUCCESS` when work completes without failures
- `PARTIAL` when both successful and failed work are present
- `FAILURE` when work fails without success
- `SKIPPED` for the daily storage-ceiling guard

No sensitive error text or provider response body will be emitted in
scheduled-run logs. Existing repository `lastError` behavior remains available
for operational diagnosis but is not part of scheduled log attributes.

## Risks / Trade-offs

- **Hobby cadence limit** → Vercel currently requires at least 15-minute
  intervals on Hobby, while the requested tick is 10 minutes. Production
  therefore requires a Vercel plan that supports the 10-minute cadence. If the
  active project remains on Hobby, the exact implementation should not be
  deployed as a 10-minute schedule.
- **Path target public reachability** → The route remains on the public
  deployment surface but is protected by internal authentication. No route
  rewrite from the web service is needed beyond the existing API service
  routing.
- **Schedule overlap** → Independent runs may overlap. The existing MongoDB
  lease atomic claim prevents duplicate queue execution by competing workers.
- **Preview behavior** → New static schedules are inactive in Preview by
  default. The implementation should document explicit enablement and test
  with safe data.
- **Retries** → Path/function schedules do not add schedule-level retries.
  MongoDB job backoff remains the retry mechanism for queue work.
- **Jitter** → Vercel may shift actual start times within plan-specific jitter;
  the contract is cadence and UTC time, not exact second-level execution.

## Migration Plan

1. Update `vercel.json` with the two named schedules and remove any legacy
   `crons` entries.
2. Configure `INTERNAL_JOB_SECRET` and `CRON_SECRET` in the API deployment
   environment with the same secret value.
3. Deploy to Preview, verify the routes remain rejected without credentials
   and run a single safe invocation with valid credentials.
4. Explicitly enable Preview schedules if schedule behavior is being tested.
5. Deploy production and verify named schedule registration, first execution,
   execution history, and result logs.
6. Roll back by removing the schedule entries and redeploying; existing manual
   route auth and MongoDB queue behavior remain unchanged.
