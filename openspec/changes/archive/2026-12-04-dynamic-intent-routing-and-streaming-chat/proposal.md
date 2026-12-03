# Proposal

## Why

BuyWise currently executes the same 9-stage pipeline and renders the same rigid report template for every query—causing quick price checks to wait for full review/community synthesis, meta questions like *"How does this system work?"* to hit a cold `Outside shopping scope` wall, and follow-up Q&A to block on a spinner instead of streaming. Modern AI shopping assistants (Perplexity Shopping, ChatGPT Search) route execution depth by user intent, adapt report structure to the question type, and stream conversational responses in real time.

## What Changes

- **Intent-Routed Dynamic Research Execution:** Route `ResearchOrchestratorService` stages dynamically by query intent (`QUICK` price checks skip review/community/alternative analysis for 2–3x faster results; `COMPARE` runs parallel per-product discovery and side-by-side comparison; `REQUIREMENTS` runs category + consensus synthesis; `OUT_OF_SCOPE` stays cleanly gated).
- **Helpful `META_HELP` Intent Branch:** Distinguish questions about BuyWise itself (e.g., *"How does this system work?"*, *"What can you do?"*) from unrelated off-topic prompts (`isOutOfScope`), returning an immediate, helpful capability overview with clickable starter prompts instead of an error-like rejection.
- **Adaptive Report Layout:** Tailor `research-synthesizer` section ordering and `ReportView` presentation to the session `mode` (price-first for `QUICK`, comparison-table-first for `COMPARE`, ranked fit for `REQUIREMENTS`, and clean guidance for `META_HELP`).
- **SSE Streaming for Follow-Up Chat:** Add a NestJS `@Post()` + `@Res()` Server-Sent Events endpoint (`POST /v1/research/:id/messages/stream`) with `AbortSignal` disconnect handling and post-stream evidence-gate persistence, and update `ResearchChat` in `apps/web` to render streaming assistant deltas in real time.

## Capabilities

### New Capabilities
- None (all changes extend existing durable capabilities).

### Modified Capabilities
- `research/session-and-orchestration`: Add mode-routed pipeline stage selection (`QUICK` fast-path vs `COMPARE` vs `REQUIREMENTS`), `META_HELP` handling, and `POST /v1/research/:id/messages/stream` SSE follow-up streaming with `evidenceIds` finalization.
- `ai-provider-and-gating`: Add `isMetaHelp` intent classification in `query-parser`, optional `streamText()` support on `LlmPort` / `LlmRouterService`, and mode-adaptive section guidance in `research-synthesizer`.
- `web/research-and-discovery-pages`: Render mode-adaptive report layouts (`META_HELP`, `QUICK`, `COMPARE`, `REQUIREMENTS`) and consume SSE streaming chunks in `ResearchChat`.

## Impact

- **Contracts (`packages/dtos`):** Add `isMetaHelp` to `QueryIntentSchema`, `META_HELP` report block/notice support if needed, and SSE event schema for `/v1/research/:id/messages/stream`.
- **Backend (`apps/api`):** `modules/ai/` (`LlmPort`, `LlmRouterService`, `AiService`, `query-parser.prompt.ts`, `research-synthesizer.prompt.ts`) and `modules/research/` (`ResearchService`, `ResearchOrchestratorService`, `ResearchController`).
- **Frontend (`apps/web`):** `constants/api-routes.ts`, `features/research/lib/api.ts`, `features/research/hooks/mutations.ts`, `features/research/components/report-view.tsx`, and `features/research/components/research-chat.tsx`.
- **Documentation (`docs/`):** Update `docs/API_SPEC.md` (§6) and `docs/ARCHITECTURE.md` (§7) to document `POST /v1/research/:id/messages/stream`, `LlmPort.streamText()`, `isMetaHelp`, and recent discovery/UI updates (`source-registry.ts`, Tavily `extract()`, AI-decided clarifications, and `NoticeBar` / `ResearchProgress`).
