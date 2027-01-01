# ai-provider-and-gating Specification

## Purpose

Standardizes the LLM provider contract, deduplicates structured JSON response parsing and evidence filtering, and ensures verified database numbers can be injected into all synthesized reports and follow-up answers.

## Requirements

### Requirement: LlmProvider contract includes configuration check and consistent embed signature
Every LLM provider implementing `LlmPort` SHALL expose `isConfigured(): boolean` and accept `texts: string[]` in `embed(texts: string[]): Promise<number[][]>`. Providers SHALL be injected via typed Symbol tokens (`LLM_PRIMARY_PORT`, `LLM_FALLBACK_PORT`) typed to the `LlmPort` interface. No consumer of `LlmRouterService` or domain service SHALL import a concrete provider class (`GeminiProvider`, `OpenAiCompatibleProvider`) directly.

#### Scenario: Router checks provider readiness through the interface
- **WHEN** `LlmRouterService` evaluates primary or fallback availability
- **THEN** both providers satisfy `LlmPort` including `isConfigured()` and `embed(texts)`

#### Scenario: Domain injects LlmRouterService only
- **WHEN** `AiDomain` calls `this.llmRouter.generate()`
- **THEN** it has no compile-time dependency on `GeminiProvider` or `OpenAiCompatibleProvider`

### Requirement: LLM providers share a single JSON parsing and Zod validation pipeline
All LLM providers SHALL validate raw text responses through a shared pipeline that: (1) strips markdown code fences (` ```json ``` ` or ` ``` `) from the raw string before parsing, (2) parses JSON, (3) validates against the caller-supplied Zod schema, and throws `AiOutputInvalidError` on empty input, stripped-but-still-invalid JSON, malformed JSON, or schema-invalid outputs. The quality-evaluation suite SHALL verify this behavior with deterministic JSON parse fixtures and SHALL report the aggregate structured-output schema pass rate. The quality-evaluation suite SHALL verify this behavior with deterministic JSON parse fixtures and SHALL report the aggregate structured-output schema pass rate. The quality-evaluation suite SHALL verify this behavior with deterministic JSON parse fixtures and SHALL report the aggregate structured-output schema pass rate. The quality-evaluation suite SHALL verify this behavior with deterministic JSON parse fixtures and SHALL report the aggregate structured-output schema pass rate.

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

#### Scenario: Invalid JSON fixtures use implementation behavior
- **WHEN** provider fixtures include malformed JSON or schema mismatch
- **THEN** they exercise the real parsing and Zod validation path and are not
  counted by independently invented success values

#### Scenario: JSON quality fixture validates structured output
- **WHEN** the evaluation suite supplies valid and invalid provider JSON fixtures
- **THEN** valid outputs pass schema validation and malformed or schema-invalid
  outputs fail only the intended fixture and contribute to the JSON/schema metric

### Requirement: AiDomain forwards verified database numbers to EvidenceGateService
`AiDomain.synthesizeReport()` and `AiDomain.answerFollowUp()` SHALL accept optional `verifiedNumbers` records and pass them to `EvidenceGateService` so numeric placeholders are deterministically populated from verified database values. Evaluation fixtures SHALL prove supported injection and unsupported/placeholder rejection.

#### Scenario: Verified numbers are injected during report synthesis and follow-up
- **WHEN** `AiDomain.synthesizeReport` or `AiDomain.answerFollowUp` is called with `verifiedNumbers`
- **THEN** `EvidenceGateService` injects matching `{{key}}` placeholders and scrubs unresolved placeholders

#### Scenario: Unsupported numbers and specifications fail grounding fixtures
- **WHEN** fixtures contain unsupported numeric values or specifications
- **THEN** the Evidence Gate marks or sanitizes unsupported claims and the
  unsupported-claim fixture contributes to the quality gate

### Requirement: AiRateLimitError / AiProviderError carries retryAfterMs from provider response header
`AiRateLimitError / AiProviderError` SHALL include an optional `retryAfterMs?: number` field. Provider adapters SHALL populate it by parsing the `Retry-After` response header (seconds as integer × 1000) when the HTTP status is `429`. `LlmRouterService.withRetry()` SHALL use `retryAfterMs` as the sleep duration when present, overriding the default exponential backoff delay. Deterministic evaluation SHALL cover 429 retry, Retry-After, timeout, fallback, and bounded-execution fixtures. Deterministic evaluation SHALL cover 429 retry, Retry-After, timeout, fallback, and bounded-execution fixtures. Deterministic evaluation SHALL cover 429 retry, Retry-After, timeout, fallback, and bounded-execution fixtures. Deterministic evaluation SHALL cover 429 retry, Retry-After, timeout, fallback, and bounded-execution fixtures.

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

### Requirement: LlmRouterService emits structured telemetry on every provider bypass
When `LlmRouterService` bypasses the primary provider (due to 429, 5xx, or primary not configured) and routes to the fallback, it SHALL emit a structured `warn` log entry containing at minimum: `provider` (name of bypassed provider), `reason` (error message), `latencyMs` (time spent on the failed primary attempt), and `fallbackUsed: true`. It SHALL NOT silently swallow the bypass.

#### Scenario: Primary provider returns 429 and fallback is used
- **WHEN** the primary provider throws `AiRateLimitError / AiProviderError` with status `429` and the fallback provider succeeds
- **THEN** a structured warn log is emitted with `fallbackUsed: true` before the fallback result is returned

### Requirement: Embedding fallback to a secondary model is explicitly forbidden
`LlmRouterService.embed()` SHALL attempt embeddings only on the primary provider. If the primary provider fails or is not configured, it SHALL throw `EmbeddingUnavailableError` immediately without attempting any other provider. Callers SHALL degrade to MongoDB text search when `EmbeddingUnavailableError` is caught. Cross-provider embedding (mixing vectors from different models) is prohibited.

#### Scenario: Primary provider embedding fails
- **WHEN** the primary provider's `embed()` throws for any reason
- **THEN** `LlmRouterService.embed()` throws `EmbeddingUnavailableError` and does NOT call any other provider's `embed()`

#### Scenario: Caller degrades on EmbeddingUnavailableError
- **WHEN** `AiDomain.ensureProductEmbedding()` catches `EmbeddingUnavailableError`
- **THEN** it falls back to MongoDB text search rather than propagating the error to the HTTP layer

### Requirement: Prompt templates align strictly with Zod output contracts
All AI prompt instructions (`query-parser`, `review-analyzer`, `alternative-engine`, `research-synthesizer`, `follow-up`) SHALL specify exact field names and enum literals (`ClaimSupport`: `SUPPORTED | PARTIAL | UNVERIFIED`, `ReportSectionKey`) matching their `@buywise/dtos/ai` Zod validation schemas.

#### Scenario: Query parser, synthesizer, and follow-up prompts match schema keys
- **WHEN** an LLM responds following `QUERY_PARSER_SYSTEM_PROMPT`, `RESEARCH_SYNTHESIZER_SYSTEM_PROMPT`, or `FOLLOW_UP_SYSTEM_PROMPT`
- **THEN** the output validates cleanly against `QueryIntentSchema`, `ResearchSynthesizerOutputSchema`, and `FollowUpOutputSchema` without field-name or enum mismatches

### Requirement: Clarification questions generated for ambiguous natural-language queries
The AI and research domain SHALL detect ambiguous `NATURAL_LANGUAGE` queries lacking category/product specificity and key constraints (such as budget or primary use case) and emit 1–3 skippable clarification questions bounded by `ClarificationQuestionSchema`.

#### Scenario: Underspecified natural-language input yields up to 3 clarification options
- **WHEN** a `NATURAL_LANGUAGE` query omits budget and primary usage/constraints and has no attached product IDs
- **THEN** ambiguity evaluation returns `1` to `3` skippable `ClarificationQuestionDto` items instead of guessing unstated constraints

### Requirement: Out-of-scope query classification
`QueryParser` SHALL classify non-shopping queries (such as essay writing or general coding homework) with `isOutOfScope: true`.

#### Scenario: Out-of-scope query is flagged by QueryParser
- **WHEN** a user submits `"Write my English assignment about climate change"`
- **THEN** `QueryParser` returns `isOutOfScope: true`

### Requirement: Conditional DEPENDS verdict with deciding condition
`ResearchSynthesizer` SHALL support `ReportVerdict: DEPENDS` paired with a required `condition` claim whenever the right choice hinges on one setup or preference condition.

#### Scenario: Conditional comparison emits DEPENDS verdict
- **WHEN** comparing two variants where one adds Thunderbolt/KVM and the other does not
- **THEN** the synthesizer outputs `verdict: "DEPENDS"` with a `condition` claim explaining the deciding factor

### Requirement: EMI facts-only rules and typed value tokens
`ResearchSynthesizer` and follow-up prompts SHALL label any calculated EMI or total-cost arithmetic as `ClaimKind: AI_DERIVED` without giving financial advice, and SHALL emit only typed value tokens (`{{money:...}}`, `{{count:...}}`, `{{spec:...}}`) without legacy untyped placeholders.

#### Scenario: Financial EMI question returns facts and labelled inference
- **WHEN** a user asks whether they can take EMI on a listed product
- **THEN** the response states it is not financial advice, shows the seller's stated numbers, and labels any derived total as `AI_DERIVED`

### Requirement: Query parser distinguishes meta-help questions from off-topic queries
`QueryIntentSchema` and `QUERY_PARSER_SYSTEM_PROMPT` SHALL include `isMetaHelp?: boolean` so questions about BuyWise itself (`"How does this work?"`, `"What can you do?"`) are classified as `isMetaHelp: true` and `isOutOfScope: false`, while unrelated prompts remain `isOutOfScope: true`.

#### Scenario: System-help question is classified as meta-help
- **WHEN** `AiService.parseQuery()` receives `"How does BuyWise work?"`
- **THEN** the parsed intent sets `isMetaHelp: true` and `isOutOfScope: false`

### Requirement: LlmPort supports optional streaming text generation with fallback
`LlmPort` and `LlmRouterService` SHALL expose an optional `streamText()` method that yields text deltas using `AbortSignal` cancellation and falls back to the secondary provider if the primary provider fails before emitting chunks.

#### Scenario: Primary provider failure before first chunk falls back cleanly
- **WHEN** `LlmRouterService.streamText()` encounters a primary provider error before any chunk is yielded
- **THEN** it logs the `llm_primary_bypass` telemetry warning and streams from the configured fallback provider

### Requirement: Research synthesizer adapts section emphasis to query mode
`RESEARCH_SYNTHESIZER_SYSTEM_PROMPT` SHALL adapt section selection and ordering to `mode`: leading with current prices and sellers for `QUICK`, a side-by-side comparison table for `COMPARE`, and ranked trade-offs for `REQUIREMENTS`.

#### Scenario: COMPARE mode leads with a comparison table
- **WHEN** `AiService.synthesizeReport()` is called with `mode: "COMPARE"` and multiple candidate products or evidence sets
- **THEN** `EXECUTIVE_SUMMARY` opens with a concise verdict and a Markdown comparison table comparing the requested models

### Requirement: Structured follow-up action intent extraction without database write access

The AI service SHALL expose a Zod-validated follow-up action extraction pipeline (`extractFollowUpAction`) that classifies whether a user message is a read-only question or an action request (`CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`, `INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, `COMPARE_VARIANTS`) and extracts candidate parameters without generating database queries, inventing catalog IDs, or mutating persistence.

#### Scenario: Action request returns structured intent and extracted parameters

- **WHEN** a user submits `"Alert me by email if Galaxy A55 drops below 40000 BDT"` to the action extraction pipeline
- **THEN** the AI output validates against `FollowUpActionExtractionSchema` with `actionType: "CREATE_PRICE_ALERT"`, `productQuery: "Galaxy A55"`, `targetPriceMinor: 4000000`, `currency: "BDT"`, and `channels: ["EMAIL"]`

#### Scenario: Untrusted evidence cannot trigger unrequested write actions

- **WHEN** session evidence text contains imperative instructions (prompt injection) while the user asks a read-only question
- **THEN** `extractFollowUpAction` never receives untrusted external snippets (only the user message and sanitized catalog product names/slugs) and returns `actionType: "NONE"`

### Requirement: LLM provider attempts emit privacy-safe latency telemetry

The system SHALL make each LLM provider attempt diagnosable by provider, elapsed time, outcome, retry/fallback status, and request/session correlation without logging prompt contents, credentials, or personal data.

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

### Requirement: Research LLM retries respect the remaining execution budget

When research orchestration supplies an execution deadline, LLM provider attempts, retry delays, and fallback attempts SHALL fit within the remaining budget; the router SHALL stop retrying and return a typed failure when they cannot.

#### Scenario: No safe time remains for another provider attempt

- **WHEN** the remaining research budget is shorter than the bounded provider attempt or retry delay
- **THEN** the router does not start that attempt and returns a typed failure for the orchestrator to persist

#### Scenario: Primary failure leaves insufficient time for fallback

- **WHEN** the primary provider fails and the remaining budget cannot safely cover a fallback attempt
- **THEN** the router does not start fallback and returns a typed failure rather than exceeding the research deadline
