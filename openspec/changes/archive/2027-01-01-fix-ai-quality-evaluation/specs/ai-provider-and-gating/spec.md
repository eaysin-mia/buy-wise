# Spec Delta

## MODIFIED Requirements

### Requirement: LLM providers share a single JSON parsing and Zod validation pipeline

All LLM providers SHALL validate raw text responses through a shared pipeline that: (1) strips markdown code fences (` ```json ``` ` or ` ``` `) from the raw string before parsing, (2) parses JSON, (3) validates against the caller-supplied Zod schema, and throws `AiOutputInvalidError` on empty input, stripped-but-still-invalid JSON, malformed JSON, or schema-invalid outputs. The quality-evaluation suite SHALL verify this behavior with deterministic JSON parse fixtures and SHALL report the aggregate structured-output schema pass rate.

#### Scenario: Malformed JSON or schema mismatch triggers AiOutputInvalidError

- **WHEN** either Gemini or OpenAI-compatible fallback returns empty text, invalid JSON, or JSON failing the target Zod schema
- **THEN** the shared validation helper throws `AiOutputInvalidError` with provider context

#### Scenario: Fallback provider wraps output in markdown fences

- **WHEN** a fallback LLM provider returns a response body containing ` ```json\n{"ok":true}\n``` `
- **THEN** `parseAndValidateLlmJson` strips the fences, parses `{"ok":true}`, and returns `{ ok: true }` without throwing

#### Scenario: JSON quality fixture validates structured output
- **WHEN** the evaluation suite supplies valid and invalid provider JSON fixtures
- **THEN** valid outputs pass schema validation and malformed or schema-invalid
  outputs fail only the intended fixture and contribute to the JSON/schema metric

#### Scenario: Invalid JSON fixtures use implementation behavior
- **WHEN** provider fixtures include malformed JSON or schema mismatch
- **THEN** they exercise the real parsing and Zod validation path and are not
  counted by independently invented success values

#### Scenario: Invalid JSON fixtures use implementation behavior

- **WHEN** provider fixtures include malformed JSON or schema mismatch
- **THEN** they exercise the real parsing and Zod validation path and are not
  counted by independently invented success values

#### Scenario: JSON quality fixture validates structured output

- **WHEN** the evaluation suite supplies valid and invalid provider JSON fixtures
- **THEN** valid outputs pass schema validation and malformed or schema-invalid
  outputs fail only the intended fixture and contribute to the JSON/schema metric

#### Scenario: Invalid JSON fixtures use implementation behavior

- **WHEN** provider fixtures include malformed JSON or schema mismatch
- **THEN** they exercise the real parsing and Zod validation path and are not
  counted by independently invented success values

#### Scenario: JSON quality fixture validates structured output

- **WHEN** the evaluation suite supplies valid and invalid provider JSON fixtures
- **THEN** valid outputs pass schema validation and malformed or schema-invalid
  outputs fail only the intended fixture and contribute to the JSON/schema metric

#### Scenario: JSON quality fixture validates structured output

- **WHEN** the evaluation suite supplies valid and invalid provider JSON fixtures
- **THEN** valid outputs pass schema validation and malformed or schema-invalid
  outputs fail only the intended fixture and contribute to the JSON/schema metric

### Requirement: AiRateLimitError / AiProviderError carries retryAfterMs from provider response header

`AiRateLimitError / AiProviderError` SHALL include an optional `retryAfterMs?: number` field. Provider adapters SHALL populate it by parsing the `Retry-After` response header (seconds as integer × 1000) when the HTTP status is `429`. `LlmRouterService.withRetry()` SHALL use `retryAfterMs` as the sleep duration when present, overriding the default exponential backoff delay. Deterministic evaluation SHALL cover 429 retry, Retry-After, timeout, fallback, and bounded-execution fixtures.

#### Scenario: Provider returns 429 with Retry-After header

- **WHEN** a provider HTTP response is `429` with header `Retry-After: 5`
- **THEN** `LlmRouterService` sleeps 5000 ms before the next retry attempt, not the default exponential delay

#### Scenario: Provider returns 429 without Retry-After header

- **WHEN** a provider HTTP response is `429` with no `Retry-After` header
- **THEN** `LlmRouterService` falls back to exponential backoff starting at 500 ms

#### Scenario: Evaluation measures retry and timeout behavior
- **WHEN** provider fixtures simulate 429, timeout, fallback, or execution-budget
  exhaustion
- **THEN** provider retry counts, fallback count, success/failure outcome, and
  bounded-execution result are recorded from fixture observations

#### Scenario: Retry exhaustion and deadline exhaustion are failures
- **WHEN** retry attempts reach the configured retry limit or the execution
  deadline prevents another attempt
- **THEN** the provider outcome is classified as failure and is not converted
  into provider success by a separate implementation fixture

#### Scenario: Retry exhaustion and deadline exhaustion are failures

- **WHEN** retry attempts reach the configured retry limit or the execution
  deadline prevents another attempt
- **THEN** the provider outcome is classified as failure and is not converted
  into provider success by a separate implementation fixture

#### Scenario: Evaluation measures retry and timeout behavior

- **WHEN** provider fixtures simulate 429, timeout, fallback, or execution-budget
  exhaustion
- **THEN** provider retry counts, fallback count, success/failure outcome, and
  bounded-execution result are recorded from fixture observations

#### Scenario: Retry exhaustion and deadline exhaustion are failures

- **WHEN** retry attempts reach the configured retry limit or the execution
  deadline prevents another attempt
- **THEN** the provider outcome is classified as failure and is not converted
  into provider success by a separate implementation fixture

#### Scenario: Evaluation measures retry and timeout behavior

- **WHEN** provider fixtures simulate 429, timeout, fallback, or execution-budget
  exhaustion
- **THEN** provider retry counts, fallback count, success/failure outcome, and
  bounded-execution result are recorded from fixture observations

### Requirement: LLM provider attempts emit privacy-safe latency telemetry

The system SHALL make each LLM provider attempt diagnosable by provider, elapsed time, outcome, retry/fallback status, and request/session correlation without logging prompt contents, credentials, or personal data. Evaluation SHALL verify that privacy-sensitive fields are absent from emitted observations.

#### Scenario: LLM provider attempt succeeds

- **WHEN** an LLM provider attempt returns a valid result
- **THEN** a structured timing event records the provider, elapsed time, outcome, and available research correlation identifiers

#### Scenario: LLM provider attempt fails or falls back

- **WHEN** an LLM provider attempt fails, is retried, or triggers fallback
- **THEN** each attempt and its outcome are distinguishable in telemetry without exposing prompt contents or credentials

#### Scenario: Evaluation rejects sensitive provider telemetry

- **WHEN** provider logs or evaluation reports contain raw prompt content,
  provider response bodies, credentials, or personal identifiers
- **THEN** the privacy-sensitive telemetry fixture fails and blocks the quality gate

#### Scenario: Provider metrics distinguish fixture and live observations
- **WHEN** the evaluation report is generated
- **THEN** fixture-derived metrics are explicitly labeled as such and live
  provider metrics remain unavailable unless an opt-in observation exists
