# Proposal

## Why

BuyWise research runs multiple sequential database, search, and LLM stages, but production latency is not currently attributable to a particular stage from available Vercel logs. The API also launches the fast path as an untracked in-process promise, while retry recovery requires an explicitly invoked job tick; improve visibility and bounded execution without adding a scheduler or exceeding Hobby limits.

## What Changes

- Measure and correlate API acknowledgement, session loading, research-stage, search-provider, and LLM-provider durations without logging prompts, credentials, or personal data.
- Register background execution with a runtime-aware adapter, preserve the Mongo job record, and enforce a bounded execution/retry budget appropriate to Vercel Hobby.
- Improve delayed-submit feedback without asserting that a cold start is the cause; retain existing named-stage progress and reduce unnecessary active-session polling.
- Document that Mongo persistence does not itself run recovery: without a scheduler or persistent worker, automatic recovery after invocation termination is not guaranteed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `research/session-and-orchestration`: correlate and measure request and stage execution; bound the fast-path work.
- `system/job-queue-and-health`: connect background execution lifecycle to the runtime and state recovery limits explicitly.
- `ai-provider-and-gating`: report provider-attempt latency and constrain retries to the research execution budget.
- `ingestion/web-search-provider`: expose search-provider attempt duration and honor the research execution budget.
- `web/research-and-discovery-pages`: communicate delayed submission, preserve stage progress, and back off active-session polling.

## Impact

- API: `apps/api/src/modules/research/application/`, `apps/api/src/modules/ai/llm/`, `apps/api/src/modules/ingestion/search/`, `apps/api/src/infra/`, and Vercel API entry configuration.
- Web: `apps/web/features/research/` submit and query hooks/components.
- Tests and directly related architecture/API documentation.
- No scheduler, GitHub Actions workflow, always-on worker, paid service, or new public endpoint is included. Any runtime-specific background adapter must remain outside the research domain/application logic.
