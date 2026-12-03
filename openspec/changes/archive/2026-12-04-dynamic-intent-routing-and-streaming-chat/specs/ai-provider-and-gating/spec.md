# Spec Delta

## ADDED Requirements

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
