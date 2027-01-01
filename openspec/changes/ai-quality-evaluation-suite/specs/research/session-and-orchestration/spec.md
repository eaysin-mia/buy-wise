# Spec Delta

## MODIFIED Requirements

### Requirement: Research request and stage latency is attributable without recording query contents
The system SHALL emit structured timing data that correlates research request acceptance and stage outcomes by request and session identifiers without recording raw user input, credentials, or personal data. The evaluation suite SHALL calculate P50/P95 research and stage latency from real observations or deterministic timing fixtures and SHALL report unavailable latency baselines rather than fabricating values.

#### Scenario: Research request timing is emitted
- **WHEN** the API accepts or rejects a research creation request
- **THEN** its timing event identifies the request, outcome, and elapsed time without including the submitted query text

#### Scenario: Research stage timing is available
- **WHEN** a research stage starts, completes, skips, or fails
- **THEN** its stage key, outcome, elapsed time, request correlation, and research session identifier are available for diagnosis without exposing prompts or credentials

#### Scenario: Research request and stage latency is privacy-safe
- **WHEN** a research request and its stages complete
- **THEN** structured timing events identify the request/session correlation,
  stage, outcome, and elapsed milliseconds without raw queries or personal data

#### Scenario: Evaluation reports P50/P95 latency
- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable
- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

### Requirement: Multi-stage research execution with fast-path start and freshness reuse
Queued sessions SHALL progress asynchronously through ordered `ResearchStage` stages via atomic worker lease claiming (`RESEARCH_STAGE`) with fast-path execution and freshness DB reuse (`6h` prices/stock, `7d` reviews, `30d` specs), honoring cancellation before finalizing an evidence-gated `researchReport`. The fast path SHALL be registered with the runtime's background lifecycle and SHALL stop before its execution deadline with persisted job and session state. Evaluation SHALL measure completion count, failure count, stale-data rate, source-failure rate, and fallback/provider outcomes.

#### Scenario: Completed pipeline writes evidence-gated report and updates session status
- **WHEN** a queued research session executes through product resolution, price/spec collection, review/alternative analysis, and synthesis
- **THEN** `researchSession.stages` records per-stage timestamps and counts, unsourced claims become `UNVERIFIED`, verified DB numbers are injected from structured records, and `status` reaches `COMPLETED`

#### Scenario: Concurrent workers claim job lease atomically and respect cancellation
- **WHEN** fast-path execution and `/internal/jobs/tick` target the same queued session or the owner calls `POST /v1/research/:id/cancel` mid-run
- **THEN** only one worker acquires the `RESEARCH_STAGE` lease and a `CANCELLED` session is never overwritten back to `COMPLETED` or `PARTIAL`

#### Scenario: Stale running sessions are reaped after worker timeout
- **WHEN** a `researchSession` remains in `RUNNING` state without updates past the configured stale session timeout
- **THEN** the session reaper transitions it to `FAILED` with diagnostic failure metadata

#### Scenario: Accepted research remains registered after the HTTP response
- **WHEN** `POST /v1/research` returns `202 Accepted` while its fast path is still running
- **THEN** the runtime continues tracking that work until it completes or reaches its execution deadline, rather than relying on an untracked background promise

#### Scenario: Research approaches its execution deadline
- **WHEN** the remaining execution budget is insufficient to safely continue the current research work
- **THEN** the system records a non-success outcome and persists recoverable job/session state before the runtime deadline

#### Scenario: Research quality runner records real outcomes
- **WHEN** evaluation runs against fixture-backed or instrumented research
  stages
- **THEN** it records completion count, failure count, stale-data rate,
  source-failure rate, provider fallback count, and provider outcomes

#### Scenario: Fixture avoids production user data
- **WHEN** evaluation runs the normal suite
- **THEN** it uses deterministic fixtures and mocks without production user
  records, live external websites, or live paid providers
