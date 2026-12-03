# Tasks

## 1. Shared DTO Contracts (`@buywise/dtos`)

- [x] 1.1 Add `isMetaHelp: z.boolean().optional()` to `QueryIntentSchema` in `packages/dtos/src/ai/query-parser.dto.ts`, add `META_HELP` notice/block support if needed in `packages/dtos/src/research/`, and verify `pnpm --filter @buywise/dtos build` and `pnpm --filter @buywise/dtos typecheck` pass.
- [x] 1.2 Add `ResearchStreamEventSchema` (for `delta` and `done` SSE payloads) to `@buywise/dtos/research` and verify `pnpm --filter @buywise/dtos build` passes.

## 2. AI Layer (`apps/api/src/modules/ai`)

- [x] 2.1 Update `QUERY_PARSER_SYSTEM_PROMPT`, `query-fallback.parser.ts`, and `AiService.parseQuery()` to classify `isMetaHelp` separately from `isOutOfScope`, and add unit tests in `ai-parse-query.spec.ts` verifying `"How does this system work?"` vs `"Write a poem"`.
- [x] 2.2 Update `RESEARCH_SYNTHESIZER_SYSTEM_PROMPT` with mode-specific section ordering (`QUICK`, `COMPARE`, `REQUIREMENTS`) and verify `prompt-contracts.spec.ts` passes.
- [x] 2.3 Add optional `streamText()` to `LlmPort`, `GeminiProvider` (`streamGenerateContent?alt=sse`), `OpenRouterProvider` (`stream: true`), `OpenAiCompatibleProvider` (`stream: true`), and `LlmRouterService.streamText()` (with `AbortSignal` propagation and pre-chunk fallback telemetry), and add unit tests in `llm-router.service.spec.ts`.

## 3. Research Pipeline & SSE Endpoint (`apps/api/src/modules/research`)

- [x] 3.1 Add `PIPELINE_MODES` table in `research.rules.ts` and route `ResearchOrchestratorService.runPipeline()` stages by `mode` (`QUICK` skips review/community/alternative stages), verifying stage statuses in `research-orchestrator.service.spec.ts`.
- [x] 3.2 Handle `isMetaHelp` in `ResearchService.createResearch()` (immediate `COMPLETED` capability overview with clickable shopping starter `followups`, zero quota charge) and verify in `research.service.spec.ts`.
- [x] 3.3 Add `POST /v1/research/:id/messages/stream` in `ResearchController` using `@Post()` + `@Res()` Express SSE (`Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `req.on('close')` abort), persisting `USER` and evidence-gated `ASSISTANT` messages before emitting `done`, and verify in `research.controller.spec.ts` and `research.service.spec.ts`.

## 4. Frontend Adaptive UI & Streaming Chat (`apps/web`)

- [x] 4.1 Update `API_ROUTES` (`apps/web/constants/api-routes.ts`), add `streamResearchFollowUp()` in `apps/web/features/research/lib/api.ts`, and wire progressive streaming state into `ResearchSessionClient` and `ResearchChat` (`apps/web/features/research/components/research-chat.tsx`).
- [x] 4.2 Update `ReportView` (`apps/web/features/research/components/report-view.tsx`) to render `META_HELP` cleanly without shopping verdict/stale banners and adapt `QUICK` vs `COMPARE` section prominence, verifying with `pnpm --filter web test`.

## 5. Documentation & End-to-End Verification

- [x] 5.1 Update `docs/API_SPEC.md` (§6) and `docs/ARCHITECTURE.md` (§7) to document `POST /v1/research/:id/messages/stream`, `LlmPort.streamText()`, `isMetaHelp`, mode-routed pipelines, `source-registry.ts` / Tavily `extract()`, AI-decided clarifications, and `NoticeBar` / `ResearchProgress` behavior, and verify links/formatting.
- [x] 5.2 Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` across all workspace packages and confirm zero errors, zero warnings, and all `architecture-boundaries.spec.ts` checks pass.
