# Design

## Context

See `proposal.md` for motivation and scope. Existing backend modules (`infra`, `admin`, `ai`, `catalog`, `ingestion`, `evidence`, `prices`, `listings`, `matching`, `system`) already enforce BuyWise's acyclic DAG and 4-layer clean architecture (`controller -> application/ -> pure domain/ + private repositories/`). `AiModule` already provides `AiService` (`parseQuery`, `analyzeReviews`, `compareAlternatives`, `synthesizeReport`, `answerFollowUp`), `LlmRouterService`, and `evidence-gate.rules.ts`, but three prompt files (`query-parser.prompt.ts`, `research-synthesizer.prompt.ts`, `follow-up.prompt.ts`) instruct outdated field names/enum values relative to `@buywise/dtos/ai`.

This design adds `ResearchModule`, expands `@buywise/dtos/research` and `JobPayloadSchema`, aligns the AI prompts with `@buywise/dtos/ai`, and wires `RESEARCH_STAGE` recovery + stale-session reaping into `SystemModule` (`/internal/jobs/tick`).

## Goals / Non-Goals

**Goals:**
- Keep the module dependency graph strictly acyclic: `SystemModule -> ResearchModule -> {MatchingModule, ListingsModule, PricesModule, EvidenceModule, CatalogModule, IngestionModule, AiModule, InfraModule}`.
- Follow the 4-layer backend convention in `apps/api/src/modules/research/` (`research.controller.ts`, `application/`, `domain/`, private `repositories/`).
- Guarantee idempotent session creation via `Idempotency-Key` (24h replay window), accurate per-user/guest quota enforcement without charging clarification pauses, atomic deletion across session/report/messages, and owner/share authorization isolation.
- Start queued sessions immediately via fast-path background execution while keeping `RESEARCH_STAGE` jobs + stale `RUNNING` session reaping in `/internal/jobs/tick` as durable recovery.
- Assemble report `sources` at read time from cited `ACTIVE` `evidence` records so report documents store only `evidenceIds`.

**Non-Goals:**
- Implementing deferred Phase 2 modules (`reviews`, `community`, `insights`, `me`, `alerts`); stages without backing feeds extract available `evidence` (`USER_OPINION` / `COMMUNITY_OPINION`) or mark `SKIPPED` cleanly.
- Streaming transport (SSE/WebSockets); frontend clients poll `GET /v1/research/:id`.
- Frontend UI views in `apps/web` (handled separately in Phase 4).

## Decisions

### 1. Module DAG and System Integration
- **`ResearchModule`** imports `InfraModule`, `AiModule`, `CatalogModule`, `EvidenceModule`, `PricesModule`, `ListingsModule`, `IngestionModule`, and `MatchingModule`, exporting `ResearchService` and `ResearchOrchestratorService`.
- **`SystemModule`** imports `ResearchModule` so `InternalJobsController` (`/internal/jobs/tick`) can:
  1. Call `ResearchService.reapStaleSessions()` on each tick before/after draining queue work, marking `RUNNING` sessions whose `updatedAt` exceeds the stale threshold (10 minutes) as `FAILED`.
  2. Dispatch `job.type === 'RESEARCH_STAGE'` to `ResearchOrchestratorService.executeQueuedJob(job)`.
- *Alternative considered:* Putting orchestration logic inside `SystemModule` or emitting an in-process event bus. Rejected because `SystemModule` must stay a thin adapter over module `application/` facades (`AGENTS.md` §3.4) and in-process buses violate our lean architecture rules.

### 2. Clean 4-Layer Structure in `apps/api/src/modules/research/`
- **`research.controller.ts`**: Thin HTTP adapter using `@Session()` (narrowed cleanly without non-null `!` assertions), `@Public()` on `GET /v1/research/share/:token` (declared BEFORE `:id` parameterized routes so Express matches static paths first), a `createParamDecorator()` `@IdempotencyKey({ schema: IdempotencyKeyHeaderSchema })` decorator validated automatically by `StandardSchemaValidationPipe`, `@Query({ schema })`, `@Body({ schema })`, `@Param('id', { schema: ObjectIdStringSchema })`, explicit `@HttpCode()` (`202` for `create`/`clarify`/`regenerate`, `200` for `cancel`/`share`, `201` for `POST :id/messages`, `204` for `DELETE`s), and value imports for all DI constructor dependencies (never `import type` on injected services or `Scope.REQUEST`).
- **`application/research.service.ts`**: Coordinates `Idempotency-Key` lookup/replay, quota checks, `AiService.parseQuery` + pure clarification detection, session lifecycle (`clarify`, `cancel`, `regenerate`, `delete`, `share`/`unshare`), cursor-paginated list/messages reads, read-time `sources` hydration on `ResearchReportDto`, grounded follow-up Q&A (`AiService.answerFollowUp`), and clock-injectable stale session reaping (`reapStaleSessions(nowMs)`). Multi-collection deletes inside `TransactionService.withTransaction` execute Mongoose operations strictly sequentially (`await` one after another, never `Promise.all` on a shared `ClientSession`).
- **`application/research-orchestrator.service.ts`**: Runs the ordered `ResearchStage` pipeline (`IDENTIFY_PRODUCT`, `FIND_SELLERS`, `COLLECT_PRICES`, `COLLECT_SPECS`, `COLLECT_REVIEWS`, `COLLECT_COMMUNITY`, `FIND_ALTERNATIVES`, `ANALYZE`, `BUILD_REPORT`):
  - Acquires a single-winner atomic lease via `JobQueueService.claimById(jobId, workerId, leaseMs)` so fast-path background execution and `/internal/jobs/tick` never run the same `RESEARCH_STAGE` job concurrently. Tracks active fast-path promises with `OnModuleDestroy` draining/abort checks so graceful shutdown and tests leave zero dangling timers or handles.
  - Checks freshness thresholds (`6h` listings/prices, `7d` reviews, `30d` specs) to reuse existing DB evidence/prices and invokes `ResolveProductUseCase` / `IngestUrlUseCase` / `RefreshProductUseCase` only when needed. Checks cooperative cancellation before and after synthesis, finalizing atomically (`{ _id, status: { $ne: 'CANCELLED' } }`) so cancelled sessions stay `CANCELLED`.
  - Builds a deterministic `verifiedNumbers` map (minor-unit prices formatted deterministically, offer counts, historical lows/averages) and verified structured context for `AiService.synthesizeReport()`, writing `researchReport` (with `schemaVersion: 1`, `dataSnapshotAt`, `staleAfter`), updating `researchSession.reportId`, and finalizing `COMPLETED` (or `PARTIAL` if a non-fatal stage failed).
- **`domain/research.rules.ts` & `domain/research.errors.ts`**: Pure TypeScript only — clarification necessity detection (only `NATURAL_LANGUAGE` without attached `productIds` and missing key constraints), quota calculation helpers, freshness window evaluation, verified numbers builder, share token validation, and typed `AppDomainError` subclasses (`ResearchSessionNotFoundError`, `ResearchReportNotFoundError`, `ResearchOwnershipError`, `ResearchStateConflictError`, `ResearchUnauthorizedError`).
- **`repositories/{research-session,research-message,research-report}/`**: Module-private Mongoose 9 schemas, `.lean()` queries with `Model<XDocument>` / `QueryFilter<XDocument>`, `{ returnDocument: 'after', runValidators: true }` on update/upsert mutations, `TransactionService.unwrapSession(tx)`, `_id`-aligned cursor compound indexes (`{ userId: 1, _id: -1 }` on sessions, `{ sessionId: 1, _id: 1 }` on messages, `{ sessionId: 1 }` unique on reports, partial `{ status: 1, updatedAt: 1 }` scoped to `{ status: 'RUNNING' }` on sessions, no redundant single-field indexes duplicating compound prefixes), and `.mapper.ts` DTO translators.

### 3. `Idempotency-Key` 24-Hour Replay & Quota Tracking Strategy
- **MongoDB partial index constraint:** MongoDB partial filter expressions evaluate statically (`{ idempotencyKey: { $exists: true } }`), not dynamically with `Date.now()`. Therefore `ResearchSessionSchema` indexes `{ userId: 1, idempotencyKey: 1 }` as `unique` with `partialFilterExpression: { idempotencyKey: { $exists: true } }`.
- **Service logic:** On `POST /v1/research`, `ResearchService` receives the Zod-validated `Idempotency-Key` (`1..128` trimmed printable chars), queries an existing matching `(userId, idempotencyKey)` within the last 24 hours (and catches Mongo `11000` duplicate key errors on concurrent requests), returning the cached `{ id, status, clarifications }` immediately without charging quota or re-enqueuing execution. If a matching key older than 24 hours exists, the expired `idempotencyKey` field is unset atomically first before creating the new session cleanly.
- **CORS preflight:** Verify browsers forwarding `Idempotency-Key` and `x-request-id` succeed across `WEB_ORIGIN` in `configureApp` tests.
- **Bounded Quota Accounting:** Because `NEEDS_CLARIFICATION` sessions do not consume quota until clarified/queued AND `POST /v1/research/:id/regenerate` also consumes quota, `ResearchSessionDocument` stores `quotaCharges: Date[]` pushed with `{ $each: [now], $slice: -50 }` (bounding document size cleanly) and indexed with `{ userId: 1, quotaCharges: 1 }`. Counting events in `quotaCharges` within the role window (`1h` / max `5` for anonymous, `24h` / max `20` for registered accounts) atomically captures direct creation, clarification submission/skip, and regeneration without requiring an extra collection.

### 4. Read-Time `sources` Hydration & Cross-Module Export Methods
- Check existing `EvidenceService` and `SourcesService` exports: add read-only batch lookup helpers (`findEvidenceByIds(ids: string[])` on `EvidenceService` and `findSourcesByIds(ids: string[])` on `SourcesService`, deduplicating `ObjectId` queries cleanly) so `ResearchService` can assemble `sources` citations for `researchReport` in two constant-count `.find({ _id: { $in } }).lean()` calls instead of N+1 lookups. Also reuse `ListingsService.getProductListings` and `PricesService.getPriceSummary` / `getPriceHistory` directly.

### 5. AI Prompt Alignment & Clarification Support
- Update `QUERY_PARSER_SYSTEM_PROMPT`, `RESEARCH_SYNTHESIZER_SYSTEM_PROMPT`, and `FOLLOW_UP_SYSTEM_PROMPT` to match `QueryIntentSchema`, `ResearchSynthesizerOutputSchema` (`verdict`, `sections[{ key, title, body, claims }]`, `fit[{ productId, variantId, rank, passed, tradeoffs }]`, `ClaimSupport: SUPPORTED | PARTIAL | UNVERIFIED`), and `FollowUpOutputSchema` (`answer`, `evidenceIds`, `claims`).
- Clarifications use deterministic domain rules in `research.rules.ts` inspecting parsed `QueryIntentDto` + `rawInput` + `inputType` + `productIds` (`max 1 turn`, `1..3` skippable budget/use-case/priority questions for ambiguous `NATURAL_LANGUAGE` queries only — avoiding an extra LLM latency hop just to form clarification prompts).

### 6. `@buywise/dtos` Contract Rules
- Expand `@buywise/dtos/research` with `ResearchSessionSchema`, `ResearchReportSchema`, `ResearchMessageSchema`, `ReportSourceCitationSchema`, `ShareResearchResponseSchema`, `PaginatedResearchSessionsSchema`, `PaginatedResearchMessagesSchema`, and optional `requirements` on `CreateResearchSchema`.
- Follow `architecture-boundaries.spec.ts` leaf constraints strictly: import shared AI schemas (`ModelInfoSchema`, `SynthesizedClaimSchema`, `ProductFitSchema`, `ParsedRequirementSchema`, `ParsedPrioritySchema`) inside `packages/dtos/src/research/research.dto.ts` solely for schema composition — zero cross-subpath `export ... from` re-exports.
- Add optional `researchSessionId: ObjectIdStringSchema.optional()` to `JobPayloadSchema` (`packages/dtos/src/sources/sources.dto.ts`) and `JobPayloadSubdocument` (`job.schema.ts`).

## Risks / Trade-offs

- **Fast-path background work cut short by Cloud Run scale-down** → Every queued run also persists a `RESEARCH_STAGE` job in Mongo (`JobQueueService`). If an in-flight worker crashes or times out, stale `RUNNING` sessions are reaped (`reapStaleSessions()`) and queued/reclaimed `RESEARCH_STAGE` jobs are resumed or failed cleanly by `POST /internal/jobs/tick`.
- **LLM structured output instability or quota exhaustion during synthesis** → `LlmRouterService` retries `429`s with `Retry-After`, falls back to OpenAI-compatible provider with structured warning logs, and if synthesis fails cleanly during a non-critical step or yields partial claims, `applyReportGate` / domain fallback ensures numbers come strictly from verified DB snapshots and unsourced claims degrade to `UNVERIFIED`.
- **Ambiguity re: `clarify` / `regenerate` HTTP codes** → Standardizing both async job triggers (`POST /v1/research`, `POST /v1/research/:id/clarify`, `POST /v1/research/:id/regenerate`) on `202 Accepted` aligns directly with `API_SPEC.md` §1 (`202` for async jobs), while synchronous mutations (`cancel`, `share`, `POST messages`) use `200`/`201` and deletes use `204`.
