# Tasks

## 1. Schedule Configuration

- [x] 1.1 Replace legacy or absent scheduler configuration in `vercel.json`
  with named `buywise-tick` and `buywise-daily` static `path` schedules using
  the exact UTC crons and POST paths in `design.md`; verify the JSON is
  accepted by Vercel and no legacy `crons` entries remain.
- [x] 1.2 Add a focused schedule-configuration test that reads `vercel.json`
  and verifies both named schedules, cron expressions, timezone, path, and
  POST method; run the relevant API or root test command.

## 2. Internal Authentication

- [x] 2.1 Extend `InternalSecretGuard` to accept a valid
  `x-internal-secret` or matching Vercel Bearer credential backed by
  `INTERNAL_JOB_SECRET` while retaining 401/403 behavior; verify missing,
  invalid, and valid guard unit tests pass.
- [x] 2.2 Document deployment configuration where `INTERNAL_JOB_SECRET` and
  `CRON_SECRET` contain the same secret; verify documentation contains no
  example secret value and no runtime environment value is logged.

## 3. Operational Result Metrics

- [x] 3.1 Extend `@buywise/dtos/sources` tick and daily operational result
  schemas only with bounded, optional privacy-safe metrics needed for duration,
  outcome, retry, skipped work, and request ID; verify DTO package
  typecheck/tests.
- [x] 3.2 Update `InternalJobsController` to record tick/daily start and finish,
  duration, work counters, outcome, retry count, skipped work, and request ID
  through structured logger attributes; verify no payload or credential fields
  are emitted and no existing queue logic is moved outside application/repository
  boundaries.

## 4. Tick Run Behavior

- [x] 4.1 Add focused tick controller tests for successful work, no available
  work, partial success/failure, and expired/reaped work; verify the relevant
  API unit-test command passes.
- [x] 4.2 Verify tick telemetry records `SUCCESS`, `NO_WORK`, `PARTIAL`, or
  `FAILURE` consistently and never includes job payload, prompt, search text,
  provider body, or credential content.

## 5. Daily Run Behavior

- [x] 5.1 Add focused daily controller tests for processed variants and the
  400 MB storage-ceiling skip; verify the relevant API unit-test command
  passes.
- [x] 5.2 Verify daily telemetry records duration, variants processed, skipped
  work, storage state, outcome, and request ID without exposing sensitive
  values.

## 6. Scheduler Operations Documentation

- [x] 6.1 Update `docs/ENV_REFERENCE.md` and the scheduler section of
  `docs/ARCHITECTURE.md` with the exact schedule configuration,
  authentication path, Preview behavior, local testing, manual one-time
  operation, pause/rerun steps, retry behavior, and monitoring locations.
- [x] 6.2 Add or update the `PLAN.md` checkbox only after implementation and
  verification are complete; verify the roadmap item matches the delivered
  scope.

## 7. Local and Deployment Verification

- [x] 7.1 Verify local schedule testing using the current Vercel CLI:
  link/develop and invoke the named schedules locally, or document the exact
  supported local command if the monorepo service target cannot use the
  scheduler locally.
- [x] 7.2 Verified Preview behavior: the 15-minute deployment built successfully,
  both routes rejected missing internal credentials with 401, and schedules
  remained inactive unless explicitly enabled for Preview testing.
- [x] 7.3 Verified production behavior and execution history: the tick and daily
  schedules are active, manual executions succeeded, and logs contain
  privacy-safe outcomes and durations without credential or payload fields.
- [x] 7.4 Confirm the 15-minute Hobby-compatible tick cadence from the live
  Vercel deployment rejection; no paid-plan requirement remains.

## 8. Repository Validation

- [x] 8.1 Run `pnpm lint` and verify it passes with zero errors.
- [x] 8.2 Run `pnpm typecheck` and verify it passes with zero errors.
- [x] 8.3 Run relevant schedule/auth/controller tests and then `pnpm test`; if
  the full suite is too expensive, run the relevant dashboard/Vercel paths
  and record the exact commands.
- [x] 8.4 Run `pnpm build` and verify the monorepo build succeeds.

## Workflow follow-up

- Archive this change after implementation review and verification are complete.
