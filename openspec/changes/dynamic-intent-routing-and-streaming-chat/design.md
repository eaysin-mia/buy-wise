# Design

## Context

BuyWise enforces a strict 4-layer NestJS backend (`controller` → `application/` → `domain/` + private `repositories/`) with shared `@buywise/dtos` Zod contracts and an evidence-gating layer (`evidence-gate.rules.ts`) that forbids unverified numeric or factual claims. Unlike open-ended tool-calling templates (e.g., Vercel AI SDK `useChat` loops), BuyWise must keep deterministic pipelines, explicit evidence citations, and zero unguarded LLM tool sprawl (`AGENTS.md` §3.5).

See `proposal.md` for motivation and `specs/` for behavioral requirements.

## Goals / Non-Goals

**Goals:**
- Route research pipeline stages dynamically by `mode` (`QUICK`, `COMPARE`, `REQUIREMENTS`) so quick price checks complete 2–3x faster without sacrificing evidence grounding.
- Distinguish `isMetaHelp` (*"How does BuyWise work?"*) from `isOutOfScope` (*"Write a poem"*) at query-parse time without burning Tavily or synthesis quota.
- Stream follow-up Q&A answers in real time using NestJS `@Post()` + `@Res()` Express SSE while preserving `AuthGuard` execution, `AbortSignal` cleanup, and post-stream `evidence-gate.rules.ts` persistence.
- Adapt `ReportView` presentation to `mode` and `META_HELP` without stacking redundant banners.

**Non-Goals:**
- Introducing autonomous multi-agent loops or unbounded client-side tool calling.
- Replacing structured JSON synthesis (`ANALYZE` / `BUILD_REPORT`) with unvalidated raw text streaming—structured report sections remain Zod-validated and evidence-gated.
- Adding `@ai-sdk/*` or LangChain dependencies when native `fetch()` + Express SSE + Zod satisfy all requirements cleanly.

## Decisions

### 1. Mode-Routed Stage Table in `ResearchOrchestratorService`
- **Choice:** Define a declarative `PIPELINE_MODES` configuration in `research.rules.ts` mapping each `ResearchMode` (`QUICK`, `PRODUCT`, `COMPARE`, `REQUIREMENTS`, `ALTERNATIVES`, `DEEP`) to which optional stages run (`runReviews`, `runCommunity`, `runAlternatives`), aligned with `docs/API_SPEC.md` §6 (`QUICK` synchronous `200` fast-path when fresh cached data satisfies the query).
- **Rationale:** Keeps orchestration declarative and table-driven (no `if/else` sprawl). `QUICK` skips `COLLECT_REVIEWS`, `COLLECT_COMMUNITY`, `FIND_ALTERNATIVES`, and `ANALYZE`, cutting 1–2 LLM calls and 1–2 web searches.
- **Alternative Considered:** Full autonomous tool-calling agent deciding next steps at runtime. Rejected per `AGENTS.md` §3.5 and latency/cost predictability.

### 2. `isMetaHelp` Branch in `QueryIntentSchema` + `ResearchService`
- **Choice:** Add `isMetaHelp: z.boolean().optional()` to `QueryIntentSchema` (`packages/dtos/src/ai/query-parser.dto.ts`) and handle `isMetaHelp` in `ResearchService.createResearch()` alongside `isOutOfScope` (with deterministic regex fallback in `query-fallback.parser.ts`).
- **Rationale:** Returning a zero-quota, immediately `COMPLETED` `META_HELP` report with `PRODUCT_OVERVIEW` + clickable `followups` reuses the existing `ResearchSession` / `ResearchReport` persistence model without adding new collections or routes.

### 3. NestJS `@Post()` + `@Res()` SSE for Follow-Up Streaming
- **Choice:** Implement `POST /v1/research/:id/messages/stream` using `@Post()` + `@Res()` on Express rather than NestJS `@Sse()`.
- **Rationale:** NestJS `@Sse()` only supports `GET` and flushes headers before `AuthGuard` or `StandardSchemaValidationPipe` can return clean `401`/`400` JSON errors. Using `@Post()` + `@Res()` runs all guards and Zod pipes before setting `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, and `X-Accel-Buffering: no`. Polling `GET /v1/research/:id` remains for async research job progress (`docs/ARCHITECTURE.md` §7), while SSE is scoped specifically to follow-up Q&A.
- **Evidence Gate Compatibility:** `LlmRouterService.streamText()` streams prose chunks (`event: delta`) while `ResearchService` attaches the `req.on('close', ...)` `AbortController` signal. Once the stream finishes, `applyFollowUpGate()` validates cited `evidenceIds` from the session's `evidence` records, persists both `USER` and `ASSISTANT` `researchMessage` documents, and emits `event: done` with the verified `PostResearchMessageResponseDto` JSON.
- **Fallback:** Keep `POST /v1/research/:id/messages` intact for non-streaming callers and automated tests.

### 4. Frontend SSE Consumption in `ResearchChat`
- **Choice:** Add `streamResearchFollowUp()` in `apps/web/features/research/lib/api.ts` using native `fetch()` + `ReadableStream` SSE line parser, wired into `ResearchSessionClient` state (`streamingText` buffer) and clearing into the TanStack Query `researchKeys.messages(sessionId)` cache on `done`.
- **Rationale:** Zero new frontend packages; preserves `API_ROUTES` and `@buywise/dtos` Zod validation on the final `done` payload.

## Risks / Trade-offs

- **[Reverse-proxy SSE buffering]** → Mitigation: Set `Cache-Control: no-cache, no-transform`, `Connection: keep-alive`, and `X-Accel-Buffering: no` on the NestJS response, and configure Next.js rewrite/timeout cleanly.
- **[Client disconnect mid-stream]** → Mitigation: Bind `req.on('close', () => controller.abort())` to `LlmRouterService.streamText()` so upstream Gemini/OpenRouter generation aborts immediately without wasting tokens.
- **[Streaming prose vs. strict JSON `FollowUpOutputSchema`]** → Mitigation: Stream natural-language Markdown directly in `/messages/stream` using verified `verifiedNumbers` injected into the prompt context, then match/cap `evidenceIds` against valid session evidence before persisting and emitting `done`.
