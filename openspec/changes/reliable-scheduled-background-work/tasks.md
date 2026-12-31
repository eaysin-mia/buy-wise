# Tasks

## 1. Schedule Configuration

- [ ] 1.1 Replace legacy or absent scheduler configuration in `vercel.json`
  with named `buywise-tick` and `buywise-daily` static `path` schedules using
  the exact UTC crons and POST paths in `design.md`; verify the JSON is
  accepted by Vercel and no legacy `crons` entries remain.
- [ ] 1.2 Add a focused schedule-configuration test that reads `vercel.json`
  and verifies both named schedules, cron expressions, timezone, path, and
  POST method; run the relevant API or root test command.

## 2. Internal Authentication

- [ ] 2.1 Extend `InternalSecretGuard` to accept a valid
  `x-internal-secret` or matching Vercel Bearer credential backed by
  `INTERNAL_JOB_SECRET` while retaining 401/403 behavior; verify missing,
  invalid, and valid guard unit tests pass.
- [ ] 2.2 Document deployment configuration where `INTERNAL_JOB_SECRET` and
  `CRON_SECRET` contain the same secret; verify documentation contains no
  example secret value and no runtime environment value is logged.

## 3. Operational Result Metrics

- [ ] 3.1 Extend `@buywise/dtos/sources` tick and daily operational result
  schemas only with bounded, optional privacy-safe metrics needed for duration,
  outcome, retry, skipped work, and request ID; verify DTO package
  typecheck/tests.
- [ ] 3.2 Update `InternalJobsController` to record tick/daily start and finish,
  duration, work counters, outcome, retry count, skipped work, and request ID
  through structured logger attributes; verify no payload or credential fields
  are emitted and no existing queue logic is moved outside application/repository
  boundaries.

## 4. Tick Run Behavior

- [ ] 4.1 Add focused tick controller tests for successful work, no available
  work, partial success/failure, and expired/reaped work; verify the relevant
  API unit-test command passes.
- [ ] 4.2 Verify tick telemetry records `SUCCESS`, `NO_WORK`, `PARTIAL`, or
  `FAILURE` consistently and never includes job payload, prompt, search text,
  provider body, or credential content.

## 5. Daily Run Behavior

- [ ] 5.1 Add focused daily controller tests for processed variants and the
  400 MB storage-ceiling skip; verify the relevant API unit-test command
  passes.
- [ ] 5.2 Verify daily telemetry records duration, variants processed, skipped
  work, storage state, outcome, and request ID without exposing sensitive
  values.

## 6. Scheduler Operations Documentation

- [ ] 6.1 Update `docs/ENV_REFERENCE.md` and the scheduler section of
  `docs/ARCHITECTURE.md` with the exact schedule configuration,
  authentication path, Preview behavior, local testing, manual one-time
  operation, pause/rerun steps, retry behavior, and monitoring locations.
- [ ] 6.2 Add or update the `PLAN.md` checkbox only after implementation and
  verification are complete; verify the roadmap item matches the delivered
  scope.

## 7. Local and Deployment Verification

- [ ] 7.1 Verify local schedule testing using the current Vercel CLI:
  link/develop and invoke the named schedules locally, or document the exact
  supported local command if the monorepo service target cannot use the
  scheduler locally.
- [ ] 7.2 Verify Preview behavior with schedules inactive by default and
  explicitly enable only the schedules needed for safe testing; verify manual
  valid/invalid authentication requests.
- [ ] 7.3 Verify production behavior and execution history after deployment,
  including the first tick/daily run, result metrics, and absence of sensitive
  log fields.
- [ ] 7.4 Confirm or explicitly block deployment on Hobby plans because current
  Vercel documentation requires at least 15-minute cadence on Hobby; record
  the remaining plan requirement if the project cannot run the 10-minute tick.

## 8. Repository Validation

- [ ] 8.1 Run `pnpm lint` and verify it passes with zero errors.
- [ ] 8.2 Run `pnpm typecheck` and verify it passes with zero errors.
- [ ] 8.3 Run relevant schedule/auth/controller tests and then `pnpm test`; if
  the full suite is too expensive, run the relevant dashboard/Vercel paths
  and record the exact commands.
- [ ] 8.4 Run `pnpm build` and verify the monorepo build succeeds.

## Workflow follow-up

- Archive this change after implementation review and verification are complete.
