# research/session-and-orchestration Specification

## Purpose

Orchestrates persistent multi-stage AI product research sessions (`researchSession`), evidence-gated buying reports (`researchReport`), and grounded follow-up Q&A (`researchMessage`) with `Idempotency-Key` deduplication, per-user quotas, clarification turns, report sharing, and stale session recovery.

## Requirements

### Requirement: Research creation enforces Idempotency-Key deduplication and role-aware quotas

`POST /v1/research` (`@Session()`) SHALL require an `Idempotency-Key` header, enforce 24-hour idempotent replay without re-running queries or charging extra quota, create the `researchSession` in `QUEUED` status immediately without blocking on `ai.parseQuery`, and reject new queued sessions exceeding `1`/hour for anonymous guests or `20`/day for registered users.

#### Scenario: Missing or blank Idempotency-Key header is rejected

- **WHEN** a client sends `POST /v1/research` without a non-empty `Idempotency-Key` header
- **THEN** the API responds with `400 Bad Request` (`VALIDATION_ERROR`) without creating a session

#### Scenario: Replaying an Idempotency-Key within 24 hours returns the cached response

- **WHEN** the same user resends `POST /v1/research` with a previously used `Idempotency-Key` within 24 hours
- **THEN** the API returns `202 Accepted` with the original `{ id, status?, clarifications? }` payload without creating a duplicate session or consuming quota

#### Scenario: Exceeding guest or registered quota returns 429 AI_QUOTA_EXCEEDED

- **WHEN** an anonymous user has 1 or a registered user has 20 non-clarification sessions queued within the quota window
- **THEN** `POST /v1/research` responds with `429` (`AI_QUOTA_EXCEEDED`)

#### Scenario: POST /v1/research returns 202 QUEUED immediately before LLM query parsing

- **WHEN** a user submits a valid research request to `POST /v1/research`
- **THEN** the API persists the `QUEUED` session and returns `202 Accepted` with `{ id, status: "QUEUED" }` without awaiting `ai.parseQuery`

### Requirement: Ambiguous natural-language queries pause once for skippable clarifications

When `POST /v1/research` receives an ambiguous `NATURAL_LANGUAGE` query lacking constraints, the system SHALL save `NEEDS_CLARIFICATION` with up to 3 skippable questions without consuming quota until `POST /v1/research/:id/clarify` queues the session.

#### Scenario: Ambiguous natural-language query pauses without quota cost

- **WHEN** a user submits an underspecified `NATURAL_LANGUAGE` query without attached `@`-mention products or key constraints
- **THEN** the API responds `202 Accepted` with `status: "NEEDS_CLARIFICATION"` and 1–3 skippable `clarifications`, leaving quota unchanged

#### Scenario: Clarify submission or skip consumes quota and queues execution

- **WHEN** the session owner calls `POST /v1/research/:id/clarify` with answers or `skip: true`
- **THEN** the system verifies quota, stores answers or skip state, transitions status to `QUEUED`, starts the research pipeline, and returns `202 Accepted`

#### Scenario: Product name or URL queries never pause for clarification

- **WHEN** a user submits `inputType: "PRODUCT_NAME"` or `inputType: "URL"`
- **THEN** the API bypasses `NEEDS_CLARIFICATION`, checks quota immediately, queues the session, and returns `202 Accepted`

### Requirement: Research session read, list, cancel, regenerate, and deletion endpoints

The API SHALL expose owner-scoped `GET /v1/research` (cursor-paginated newest-first), `GET /v1/research/:id` (with `stages`, `intent`, `productIds`, `reportId`), `POST /v1/research/:id/cancel`, `POST /v1/research/:id/regenerate` (quota-checked), and `DELETE /v1/research/:id` (`204 No Content`).

#### Scenario: Non-owner session access is denied

- **WHEN** an authenticated user or guest requests `GET`, `POST`, or `DELETE` on another user's research session ID
- **THEN** the API responds with `403 Forbidden` or `404 Not Found` without exposing session data

#### Scenario: Deleting a research session removes session, report, and messages atomically

- **WHEN** the session owner calls `DELETE /v1/research/:id`
- **THEN** the system deletes the `researchSession`, linked `researchReport`, and all `researchMessage` records in one transaction and returns `204 No Content`

### Requirement: Owner-scoped and token-shared research report access with read-time sources

The API SHALL expose owner-scoped `GET /v1/research/:id/report`, `POST /v1/research/:id/share`, `DELETE /v1/research/:id/share`, and `@Public()` `GET /v1/research/share/:token` returning the stored report with read-time `sources` citations assembled from referenced `ACTIVE` evidence.

#### Scenario: Enabling and revoking a share token toggles public read access

- **WHEN** the owner calls `POST /v1/research/:id/share` and later calls `DELETE /v1/research/:id/share`
- **THEN** `GET /v1/research/share/:token` succeeds publicly while shared and returns `404 Not Found` once revoked

#### Scenario: Report reads hydrate cited evidence into sources without storing sources separately

- **WHEN** a caller fetches `GET /v1/research/:id/report` or a valid `GET /v1/research/share/:token`
- **THEN** the response includes the stored `schemaVersion`, `verdict`, `sections`, `fit`, `priceSnapshot`, `staleAfter`, and deduplicated `sources` resolved from cited `evidence` documents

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

- **WHEN** evaluation runs against fixture-backed or instrumented research stages
- **THEN** it records completion count, failure count, stale-data rate,
  source-failure rate, provider fallback count, and provider outcomes

### Requirement: Research request and stage latency is attributable without recording query contents

The system SHALL emit structured timing data that correlates research request acceptance and stage outcomes by request and session identifiers without recording raw user input, credentials, or personal data. The evaluation suite SHALL calculate P50/P95 research and stage latency only from real observations or explicitly representative deterministic timing observations and SHALL report unavailable latency baselines rather than fabricating values. The evaluation suite SHALL calculate P50/P95 research and stage latency only from real observations or explicitly representative deterministic timing observations and SHALL report unavailable latency baselines rather than fabricating values. The evaluation suite SHALL calculate P50/P95 research and stage latency only from real observations or explicitly representative deterministic timing observations and SHALL report unavailable latency baselines rather than fabricating values. The evaluation suite SHALL calculate P50/P95 research and stage latency from real observations or deterministic timing fixtures and SHALL report unavailable latency baselines rather than fabricating values.

#### Scenario: Research request timing is emitted

- **WHEN** the API accepts or rejects a research creation request
- **THEN** its timing event identifies the request, outcome, and elapsed time without including the submitted query text

#### Scenario: Research stage timing is available

- **WHEN** a research stage starts, completes, skips, or fails
- **THEN** its stage key, outcome, elapsed time, request correlation, and research session identifier are available for diagnosis without exposing prompts or credentials

#### Scenario: Evaluation reports P50/P95 latency

- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable

- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Completion and failure rates are observed

- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Evaluation reports P50/P95 latency

- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable

- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Completion and failure rates are observed

- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Baseline is unavailable

- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

#### Scenario: Completion and failure rates are observed

- **WHEN** a research run has completion or failure observations
- **THEN** completion and failure counts are calculated only from those
  observations and remain unavailable otherwise

#### Scenario: Evaluation reports P50/P95 latency

- **WHEN** observed research completion or stage duration samples exist
- **THEN** the report calculates P50 and P95 from those observations

#### Scenario: Baseline is unavailable

- **WHEN** no measured latency observations exist
- **THEN** the report marks P50/P95 as unavailable instead of inventing or
  estimating a benchmark

### Requirement: Grounded conversational follow-up Q&A on stored session evidence

`GET /v1/research/:id/messages` and `POST /v1/research/:id/messages` (`@Session()`, owner-only) SHALL persist user questions and assistant answers grounded strictly in stored session evidence and verified database metrics, capping assistant `evidenceIds` at 20 items.

#### Scenario: Follow-up answer stores verified evidenceIds and handles missing facts

- **WHEN** the session owner submits `POST /v1/research/:id/messages` with a question
- **THEN** the system saves the `USER` message, calls the follow-up AI with session evidence and verified numbers, gates unsupported claims to `UNVERIFIED`, saves the `ASSISTANT` message, and returns both records

### Requirement: Out-of-scope fast gate without quota consumption

`POST /v1/research` SHALL fast-complete `OUT_OF_SCOPE` queries with a single `NoticeCode: OUT_OF_SCOPE` block without consuming user research quota or running the 9-stage pipeline.

#### Scenario: Out-of-scope request does not consume quota

- **WHEN** a user submits `"Write my English assignment about climate change"`
- **THEN** the session completes immediately with `OUT_OF_SCOPE` notice and zero quota charge

### Requirement: Deterministic sample notices and contradiction conflict blocks

The research orchestrator and domain rules SHALL emit `VARIANT_UNCLEAR` (when phone listings omit 4G/5G connectivity), `SOURCE_PARTIAL` (when a source page is reachable but price extraction fails), `CANNOT_PREDICT` (when asked to predict future sales without history), and `CANNOT_VERIFY` (when asked to verify seller authenticity/IMEI claims), plus `conflict` blocks when a site's prose contradicts its structured listings.

#### Scenario: Contradictory source text emits a conflict block

- **WHEN** a source's prose price range differs from its structured listing prices
- **THEN** the report includes a `conflict` block preserving both values instead of silently picking one

### Requirement: Clean v2 blocks-only persistence

The research orchestrator and `ResearchReportRepository` SHALL persist typed `blocks` (`schemaVersion: 2`) without persisting legacy `sections`.

#### Scenario: Completed research report persists blocks only

- **WHEN** `BUILD_REPORT` finalizes a research session
- **THEN** the saved `researchReport` document contains `schemaVersion: 2`, `blocks`, and `notices` without `sections`

### Requirement: Mode-routed pipeline execution skips unnecessary stages for QUICK queries

`ResearchOrchestratorService` SHALL select execution stages based on session `mode`: `QUICK` price/availability checks SHALL execute product resolution, seller/price discovery, and concise report synthesis while skipping review analysis, community search, and alternative engine stages; `COMPARE` and `REQUIREMENTS` SHALL execute full multi-source synthesis.

#### Scenario: QUICK query skips review and alternative stages

- **WHEN** a research session with `mode: "QUICK"` executes through the orchestrator
- **THEN** the pipeline runs product, seller, price, and report synthesis stages and marks `COLLECT_REVIEWS`, `COLLECT_COMMUNITY`, `FIND_ALTERNATIVES`, and `ANALYZE` as `SKIPPED`

### Requirement: Meta help queries receive a helpful capability overview instead of out-of-scope rejection

When `parseQuery` classifies a user prompt as `isMetaHelp: true` (asking how BuyWise works or what it can do), `POST /v1/research` SHALL complete immediately without charging research quota and return a helpful overview report with clickable shopping starter prompts.

#### Scenario: Asking how BuyWise works returns a helpful guide

- **WHEN** a user submits `"How does this system work?"` to `POST /v1/research`
- **THEN** the API returns `200 OK` with `status: "COMPLETED"`, does not charge user quota, and includes a summary explaining BuyWise's workflow plus clickable follow-up starter prompts

### Requirement: Follow-up Q&A supports Server-Sent Events streaming

`POST /v1/research/:id/messages/stream` (`@Session()`, owner-only) SHALL stream assistant response text deltas via Server-Sent Events (`text/event-stream`) with disconnect `AbortSignal` cleanup, followed by a final `done` event containing the persisted `userMessage` and evidence-gated `assistantMessage` (`evidenceIds` capped at 20).

#### Scenario: Owner streams a follow-up answer and receives verified persistence

- **WHEN** the session owner sends `POST /v1/research/:id/messages/stream` with a valid follow-up question
- **THEN** the response streams `delta` events in real time, persists both messages in MongoDB with verified `evidenceIds`, and emits a final `done` event before closing

### Requirement: Research creation normalizes accidental leading slash commands

`ResearchService.createResearch` SHALL strip recognized leading `/command` prefixes (`/quick`, `/compare`, `/alternatives`, `/deep`, `/prices`, `/specs`, `/reviews`) from `rawInput` and map mode commands to the corresponding `ResearchMode` before calling `ai.parseQuery` or persisting the session.

#### Scenario: Accidental leading slash command in rawInput is normalized before parsing

- **WHEN** `POST /v1/research` receives `rawInput: "/alternatives Sony WH-1000XM5"`
- **THEN** the domain normalizer extracts `mode: "ALTERNATIVES"` and passes clean `rawInput: "Sony WH-1000XM5"` to `parseQuery` and session persistence

### Requirement: Anonymous guest research transfers to permanent user on Better Auth account linking

Better Auth's `anonymous` plugin SHALL invoke `AuthAccountLinkRegistry` in `onLinkAccount` so that when an anonymous guest signs up or signs in to a permanent account, `ResearchService` atomically reassigns their `researchSession`, `researchReport`, and `researchMessage` records to the permanent `userId`.

#### Scenario: Guest signs up after first research and keeps their report

- **WHEN** an anonymous guest completes 1 research session and then registers or signs in via Better Auth
- **THEN** `onLinkAccount` transfers their `researchSession`, `researchReport`, and `researchMessage` records to the new user account within a transaction

### Requirement: Preference-aware slot filling in research follow-up messages

When a follow-up message requests an action, the research service SHALL resolve catalog entities (`productId`, `variantId`) from verified session or catalog records, inspect the user's `userPreference` (when registered), and attach an `actionProposal` on the persisted assistant `researchMessage` in `NEEDS_INPUT` status (with `clarifications` and `missingFields`) when required parameters or preferences are missing or disabled, or `READY_TO_CONFIRM` status when complete.

#### Scenario: Missing target price or disabled notification channel triggers NEEDS_INPUT

- **WHEN** a registered user with `notifications.email = false` asks `"Notify me by email when Galaxy A55 drops in price"` without specifying a target price or percent drop
- **THEN** the assistant reply includes `actionProposal.status = "NEEDS_INPUT"`, `missingFields` listing the alert threshold and email notification preference, and `clarifications` asking for both

#### Scenario: Complete parameters with satisfied preferences produce READY_TO_CONFIRM

- **WHEN** a registered user with `notifications.inApp = true` asks `"Set an in-app alert for Galaxy A55 below 38000 BDT"` and the product resolves to a verified `variantId`
- **THEN** the assistant reply includes `actionProposal.status = "READY_TO_CONFIRM"` with the resolved `variantId`, `targetPriceMinor: 3800000`, `channels: ["IN_APP"]`, and `requiresAccount: true`

#### Scenario: Missing baseline price for PERCENT_DROP asks for TARGET_PRICE instead

- **WHEN** a user requests a percentage-drop alert for a product variant that has no active `currentLowest` baseline price
- **THEN** the assistant reply returns `actionProposal.status = "NEEDS_INPUT"` asking for a `TARGET_PRICE` threshold rather than proposing an invalid `PERCENT_DROP` alert

#### Scenario: Ambiguous product reference triggers a single-select clarification

- **WHEN** a user requests an action without naming a unique product and multiple session or catalog products match
- **THEN** the assistant reply returns `actionProposal.status = "NEEDS_INPUT"` with a `SINGLE_SELECT` clarification listing the candidate products instead of guessing

### Requirement: Human-in-the-loop action confirmation with preference-first execution

`POST /v1/research/:id/actions/confirm` (`@Session()`, owner-only, rate-limited, requiring `Idempotency-Key`) SHALL atomically transition `actionProposal.status` (`READY_TO_CONFIRM` to `EXECUTING` to `EXECUTED`), enforce registered `ACCOUNT` auth for user-state actions, re-validate overrides and `SafeFetcher` URLs server-side, persist any `preferencePatch` first, and execute the deterministic backend service.

#### Scenario: Preference update is saved before executing the requested action

- **WHEN** a registered user confirms an `actionProposal` that includes both `preferencePatch: { notifications: { email: true, inApp: true, webPush: false } }` and `CREATE_PRICE_ALERT`
- **THEN** the API persists the updated `userPreference` first, creates the `priceAlert`, marks `actionProposal.status = "EXECUTED"`, and returns `200 OK`

#### Scenario: Concurrent or duplicate confirmation never executes twice

- **WHEN** two concurrent `POST /v1/research/:id/actions/confirm` requests arrive with different `Idempotency-Key` headers for the same `actionId`
- **THEN** only the first request transitions `READY_TO_CONFIRM` to `EXECUTING` and runs the action, while the second returns `409 Conflict` (and matching `Idempotency-Key` retries within 24h replay the `EXECUTED` response)

#### Scenario: Anonymous guest confirming an account-only action is rejected with 403

- **WHEN** an anonymous guest calls `POST /v1/research/:id/actions/confirm` for `CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, or `SET_USER_PREFERENCE`
- **THEN** the API responds with `403 Forbidden` without mutating preferences, alerts, or saved products

#### Scenario: Cancelling a pending action marks it CANCELLED without side effects

- **WHEN** the session owner calls `POST /v1/research/:id/actions/cancel` with `{ messageId, actionId }`
- **THEN** the API transitions `actionProposal.status` to `"CANCELLED"` without executing any write service and returns `200 OK`

### Requirement: Background query parsing refunds quota for clarification, meta-help, and out-of-scope outcomes

When `ResearchOrchestratorService` executes `ai.parseQuery` in the background and resolves the session to `NEEDS_CLARIFICATION`, `META_HELP`, or `OUT_OF_SCOPE`, it SHALL clear `quotaChargedAt` on the session so the user's quota is not consumed.

#### Scenario: Meta-help or unclarified query does not consume guest quota

- **WHEN** a guest submits an ambiguous or meta-help query that transitions to `NEEDS_CLARIFICATION` or `META_HELP` during background `parseQuery`
- **THEN** `quotaChargedAt` is cleared on the session so the guest retains their 1 free research prompt
