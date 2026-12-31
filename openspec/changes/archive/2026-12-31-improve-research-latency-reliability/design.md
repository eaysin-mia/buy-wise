# Design

## Context

See `proposal.md` for the motivation and scope. `POST /v1/research` persists a session and Mongo job, then starts the fast path as an unawaited promise. The existing session stores per-stage timestamps, the browser polls active sessions every two seconds, and `/internal/jobs/tick` is the explicit path for reclaiming expired or due jobs. No scheduler is configured in the Vercel project.

LLM requests have a 60-second timeout, and the router can make up to four primary attempts followed by a retry sequence on the fallback. Vercel Hobby Node.js functions have a 300-second maximum duration. A slow provider/retry path can therefore exceed the invocation limit, but available production logs did not identify a specific slow stage: the queried recent log window returned no events and the seven-day runtime-error query returned no error clusters. Cold starts and Atlas connection latency remain hypotheses until measured.

## Goals / Non-Goals

**Goals:**

- Attribute latency to API acknowledgement, session/report reads, research stages, search attempts, and LLM attempts.
- Keep the API's asynchronous `202 Accepted` contract while tracking fast-path execution within the serverless invocation's actual deadline.
- Stop provider retries and background work early enough to persist an honest result before the function limit.
- Give users delayed feedback without presenting a cold start as a known cause.
- Reduce repeated session reads during long research while preserving prompt updates after the page is revisited.

**Non-Goals:**

- Configure a scheduler, GitHub Actions workflow, always-on worker, paid service, or new public endpoint.
- Promise automatic retry after a function crash or deployment. Without a worker/tick invocation, persisted Mongo jobs are not self-executing.
- Increase Vercel Hobby's 300-second maximum, switch the API to Edge, or pre-warm the database pool without latency evidence.
- Change research evidence requirements, provider selection, or the API's `202` response contract.

## Decisions

1. **Instrument boundaries already present in the flow.** Emit structured timing events around request acceptance and each research stage, and record provider-attempt duration/outcome for search and LLM calls. Correlate with the existing `x-request-id` and research session ID. Use existing stage timestamps where possible; do not add timing fields to public DTOs unless an implementation test proves they are needed. Never log query text, prompts, user data, credentials, or raw vendor response bodies. Use the existing JSON logs and configured Nest Observe integration; verify Observe is linked before relying on its traces.

2. **Track background execution behind an application-owned port.** The research application depends on a small background-execution/deadline contract, not Vercel APIs. The Vercel adapter registers the actual promise with `waitUntil` and supplies the runtime deadline; local/test implementations remain independent of Vercel. Keep the existing Mongo job and lease as the durable record. Do not start a second worker for a job already claimed by the fast path.

3. **Use one cooperative deadline for the research execution.** Derive the remaining Vercel runtime budget and reserve time for Mongo writes and final status/job updates. Propagate the remaining budget to search and LLM calls, bound each request/retry delay, and do not start a fallback or retry that cannot finish safely. If work cannot continue, persist a typed non-success outcome and release or back off the job rather than returning a success-shaped partial result. The specific reserve must be verified against database write latency and the function deadline; it must remain below Hobby's 300-second cap.

4. **Keep recovery semantics explicit.** An expired lease or backoff job remains recoverable through the existing tick, but a Mongo document does not run itself. Under the selected no-scheduler scope, automatic recovery after invocation termination is not guaranteed. The UI must show persisted `FAILED`/partial states and actionable retry controls rather than indefinite progress.

5. **Use neutral, delayed UI feedback and adaptive polling.** Start with the existing button/skeleton states. If submission or session/report loading is still pending after two seconds, show a dismissible message that describes waiting, not an assumed cold start. After `202`, rely on the current named-stage progress component. For active sessions, retain a two-second interval for the first 30 seconds, back off to five seconds until two minutes, then ten seconds; refetch immediately when the page becomes visible and stop at terminal status. These intervals are initial values to validate against progress freshness and Hobby invocation volume.

6. **Measure before moving Vercel regions or changing Mongo pool settings.** Record app initialization/first database readiness and request-level database timing. Confirm the Atlas region before considering a Vercel region pin; keep `minPoolSize: 0` unless data demonstrates that connection establishment dominates and the M0 connection ceiling remains safe.

## Risks / Trade-offs

- **[Runtime termination still loses in-flight work]** `waitUntil` keeps work attached to a Vercel invocation, but it does not make the job crash-proof or extend the 300-second Hobby limit → Persist job/session state before the deadline and state clearly that a tick/worker is still required for recovery.
- **[Budget exhaustion reduces retry attempts]** A provider may fail sooner rather than consume the remaining function lifetime → Return a typed persisted failure and let the existing retry or user retry path handle it; compare provider outcomes after deployment.
- **[Reduced poll frequency delays visible stage changes]** Backoff can make progress appear less current → Refetch on visibility and validate the intervals against observed stage durations.
- **[Telemetry can expose sensitive inputs if misused]** Provider inputs may contain user text → Log only IDs, provider, stage, duration, and normalized outcome; add tests that assert query/prompt content is absent.
- **[Cold start or Mongo latency may not be the bottleneck]** Optimizing either without evidence could add complexity → Use the new timing breakdown first; only then consider a region or pool change.

## Migration Plan

1. Add request, stage, and provider timing with privacy-focused tests; deploy and collect a baseline.
2. Add the runtime adapter and cooperative execution deadline; validate that success, budget exhaustion, provider failure, and interrupted work produce truthful persisted states.
3. Add delayed feedback and adaptive polling; verify a slow submit, an existing session link, and terminal-state polling in the browser.
4. Deploy with the existing Vercel service routing and environment configuration. Check a slow request's `x-request-id`, stage/provider timings, session outcome, and job lease in production logs.
5. Roll back by redeploying the previous Vercel deployment if the adapter prevents local or production startup; no database migration is planned.

## Open Questions

- Confirm the deployed Atlas region during implementation before considering a Vercel region change.
- Verify whether production Nest Observe is linked and receiving traces; if not, use structured Vercel runtime logs for the initial baseline.
