# Proposal

## Why

Phase 3's AI provider layer (`LlmRouterService`, 5 prompt pipelines, `AiService`, and `evidence-gate.rules.ts`) is already in place, but there is no `research` module or persistent orchestration pipeline connecting user queries, quotas, `Idempotency-Key` deduplication, multi-stage data collection, evidence-gated report generation, report sharing, and follow-up Q&A. Without `modules/research` and aligned prompt schemas, users cannot initiate or poll `/v1/research` sessions, and three existing LLM prompt templates (`query-parser`, `research-synthesizer`, `follow-up`) still instruct legacy JSON shapes that fail runtime Zod validation.

## What Changes

- Introduce the `research` NestJS module (`apps/api/src/modules/research/`) implementing the full `/v1/research/*` REST surface (`API_SPEC.md` §6), owning `researchSession`, `researchMessage`, and `researchReport` collections (`DATA_MODEL.md` §§4.27–4.29).
- Enforce `Idempotency-Key` request deduplication (24-hour replay window without double-enqueueing or double-charging quota), per-user research quotas (`20/day` registered accounts, `5/hour` anonymous guests), and single-turn skippable clarifications (`NEEDS_CLARIFICATION`) reserved strictly for ambiguous `NATURAL_LANGUAGE` queries without consuming quota until queued.
- Execute the 9-stage research orchestration pipeline with fast-path asynchronous execution upon queueing plus `RESEARCH_STAGE` background job recovery and stale `RUNNING` session reaping in `POST /internal/jobs/tick`, reusing catalog/evidence/price/listing records within freshness windows (`6h` prices/stock, `7d` reviews, `30d` specs) and building evidence-gated reports and grounded follow-up answers.
- Expand `@buywise/dtos/research` and `@buywise/dtos/sources` with complete Zod schemas and inferred DTO types for research sessions, reports (including read-time assembled `sources` citations), messages, sharing, optional `requirements`, and `JobPayloadSchema.researchSessionId`.
- Align `query-parser.prompt.ts`, `research-synthesizer.prompt.ts`, and `follow-up.prompt.ts` with their authoritative Zod schemas in `@buywise/dtos/ai`, and add clarification question generation rules for ambiguous natural-language queries.
- Update `PLAN.md` and `docs/ARCHITECTURE.md` status tracking once implemented (during the apply phase).

## Capabilities

### New Capabilities
- `research/session-and-orchestration`: End-to-end research session lifecycle (`POST /v1/research`, clarification, cancellation, regeneration, deletion, history/status polling, report reading/sharing, grounded follow-up Q&A), quotas, `Idempotency-Key` deduplication, 9-stage freshness-gated orchestration, fast-path execution, and stale session reaping.

### Modified Capabilities
- `ai-provider-and-gating`: Align `query-parser`, `research-synthesizer`, and `follow-up` prompt contracts with `QueryIntentSchema`, `ResearchSynthesizerOutputSchema`, and `FollowUpOutputSchema`, and support deterministic clarification detection on ambiguous `NATURAL_LANGUAGE` inputs.
- `shared-dto-contracts`: Expand `@buywise/dtos/research` with session, report, message, pagination, sharing, and `requirements` schemas/types, and add `researchSessionId` to `@buywise/dtos/sources` `JobPayloadSchema`.
- `system/job-queue-and-health`: Extend `POST /internal/jobs/tick` job dispatch to process `RESEARCH_STAGE` retry/recovery jobs and reap timed-out `RUNNING` research sessions.

## Impact

- **`packages/dtos`:** `src/research/{research.enums,research.dto,index}.ts`, `src/sources/sources.dto.ts`.
- **`apps/api`:** New `src/modules/research/` (4-layer controller, application services/use-cases, pure domain rules/errors, module-private Mongoose repositories & mappers, `__tests__/`), `src/modules/ai/prompts/`, `src/app.module.ts`, `src/modules/ingestion/repositories/job/job.schema.ts`, `src/system/{system.module,internal-jobs.controller}.ts`, `src/infra/http/configure-app.ts` (CORS `allowedHeaders` check for `Idempotency-Key` / `x-request-id`).
- **Specs & Docs (on completion):** `PLAN.md`, `docs/ARCHITECTURE.md` DAG/module status.
