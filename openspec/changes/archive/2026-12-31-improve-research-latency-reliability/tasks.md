# Tasks

## 1. Request and stage timing

- [x] 1.1 Propagate safe request/session correlation into research timing events and verify with focused API tests that query text, prompts, and credentials are never logged.
- [x] 1.2 Record duration and outcome for each research stage, including skipped and failed stages; test timestamps and structured events for each outcome.
- [x] 1.3 Update the relevant API/architecture documentation with timing fields, correlation behavior, and privacy constraints; verify the documented fields match the implementation.

## 2. Provider timing and execution budgets

- [x] 2.1 Add deadline-aware LLM attempt/retry/fallback handling and provider timing; test primary success, retry, fallback, rate-limit delay, and insufficient remaining budget.
- [x] 2.2 Bound and measure search-provider requests against the remaining research budget; test successful results, timeout, normalized failure, and absence of raw query/vendor payload logging.
- [x] 2.3 Update AI/search provider documentation with the execution-budget and telemetry behavior; run focused provider tests.
- [x] 2.4 Replace the retired Gemini generate model with the current supported Flash-Lite model; verify provider/model tests and a live fallback smoke.

## 3. Runtime-aware background execution

- [x] 3.1 Define a research-owned background execution/deadline contract and wire a Vercel adapter using the runtime's promise-tracking/deadline APIs; test that local and unit-test execution do not require a Vercel request context.
- [x] 3.2 Register the research fast path with that contract, persist a truthful result before the deadline, and preserve atomic job claiming; test response acceptance, deadline exhaustion, interruption/retry state, and duplicate claims.
- [x] 3.3 Document the 300-second Hobby limit, explicit tick recovery, and the no-scheduler limitation in the architecture and job-operation documentation; verify no scheduler or paid service was added.

## 4. Research loading and progress UX

- [x] 4.1 Add a dismissible neutral toast after two seconds for slow submission and session/report loading; test acceptance, successful resolution, failure, and preservation of the submitted draft.
- [x] 4.2 Implement adaptive active-session polling with a visibility refetch and terminal stop; test each interval boundary and verify existing named-stage progress remains the primary feedback after acceptance.
- [x] 4.3 Update the relevant web/API documentation with delayed feedback and polling behavior; run focused web tests.

## 5. Integration verification

- [x] 5.1 Run focused API and web tests plus workspace typecheck/lint and `vercel build`; resolve any regressions without changing unrelated files.
- [x] 5.2 In a correctly configured Preview deployment, submit a research request and open an existing session; correlate its `x-request-id` and session ID through acknowledgement, stage/provider timings, final status, and job state without exposing environment values.
