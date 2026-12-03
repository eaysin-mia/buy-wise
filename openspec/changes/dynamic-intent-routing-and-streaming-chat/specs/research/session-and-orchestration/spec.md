# Spec Delta

## ADDED Requirements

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
