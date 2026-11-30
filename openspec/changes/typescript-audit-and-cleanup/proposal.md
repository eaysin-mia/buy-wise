# Proposal: TypeScript End-to-End Audit, Cleanup & Architectural Hardening

## Why

An end-to-end TypeScript and architecture audit across `packages/dtos`, `apps/api`, and `apps/web` uncovered several contract mismatches, duplicated logic, bypassed environment validation, incomplete provider interfaces, and unused legacy types. Resolving these before building Phase 1–2 backend modules and frontend pages prevents runtime contract failures (such as the follow-up message payload mismatch) and establishes strict, uniform TypeScript patterns across the monorepo.

## What Changes

- **DTO & Enum Contracts (`packages/dtos`)**:
  - Add `ErrorCodeSchema` (`z.enum(...)`) alongside the `ErrorCode` constant object so error codes can be validated at runtime with Zod in both `apps/api` and `apps/web`.
  - Extract shared normalized `CountryCodeSchema` and `CurrencyCodeSchema` in `packages/dtos/src/enums.ts` and reuse them across `money.dto.ts`, `query-parser.dto.ts`, `alternative-engine.dto.ts`, and `research.dto.ts`.
  - Add `.max(20)` bounds to `evidenceIds` in `review-analyzer.dto.ts` and `alternative-engine.dto.ts` for parity with `research-synthesizer.dto.ts`.
  - Export missing inferred DTO types in `query-parser.dto.ts` (`ParsedRequirementDto`, `ParsedPriorityDto`) and `research-synthesizer.dto.ts` (`FitItemBadgeDto`, `ProductFitDto`, `ReportSectionDraftDto`).
  - Align `typescript` and `@types/node` devDependency versions across `packages/dtos`, `apps/api`, and `apps/web`.
- **API Infrastructure & Environment (`apps/api/src/infra`, `apps/api/src/app.module.ts`, `apps/api/src/main.ts`)**:
  - Add `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` to `apiEnvSchema` in `env.ts` and configure `ObserveModule` (`forRootAsync`), `main.ts` (`PORT`, `WEB_ORIGIN`), and `configure-app.ts` via `ConfigService<ApiEnv, true>` instead of raw `process.env`.
  - Replace the brittle manual 14-field `readApiEnv()` helper in `infra.module.ts` with a typed `API_ENV` provider or `ConfigService` factory.
  - Replace the `if / else if` status-to-`ErrorCode` chain in `HttpExceptionFilter` with a typed lookup map and validate `code` with `ErrorCodeSchema`.
- **AI Module Interfaces & Deduplication (`apps/api/src/modules/ai`)**:
  - Add `isConfigured(): boolean` to `LlmProvider` interface in `llm-provider.interface.ts` and align `OpenAiCompatibleProvider.embed(_texts: string[])` signature.
  - Extract duplicated JSON parsing and Zod schema validation from `GeminiProvider.generate()` and `OpenAiCompatibleProvider.generate()` into a shared `parseAndValidateLlmJson()` helper.
  - Extract a generic `filterByValidEvidence()` helper in `AiDomain` to eliminate 4x repeated `.map(...).filter(...)` in `analyzeReviews()`.
  - Forward optional `verifiedNumbers?: Record<string, string | number>` in `AiDomain.synthesizeReport()` and `AiDomain.answerFollowUp()` to `EvidenceGateService`.
  - Consolidate `filterEvidenceIds()` helper inside `EvidenceGateService`.
- **Web API Clients, Types & Research Feature (`apps/web`)**:
  - **BREAKING (internal client contract fix)**: Fix `askResearchFollowUp()` in `apps/web/features/research/lib/api.ts` to send `CreateResearchMessageDto` (`{ content, productIds?, variantIds? }`) instead of `{ question }`, matching `CreateResearchMessageSchema`.
  - Extract shared `parseApiError()` + `ApiErrorPayloadSchema` helper (using `ErrorCodeSchema` / `ErrorCode.INTERNAL_ERROR` from `@buywise/dtos`) to remove duplication between `api-client.ts` and `api-server.ts`.
  - Remove unused legacy plain interfaces (`ApiErrorResponse`, `PaginatedResult<T>`, `ActionResult<T>`) from `apps/web/types/index.ts` (or replace with Zod-backed DTOs in `@buywise/dtos` when pagination is implemented).

## Capabilities

### New Capabilities

- `shared-dto-contracts`: Standardized Zod schemas, inferred DTO types, enum definitions, and runtime-validatable `ErrorCodeSchema` in `@buywise/dtos`.
- `api-typed-infra`: Centralized Zod-validated environment configuration (`ConfigService<ApiEnv, true>`), typed `API_ENV` injection, and table-driven `HttpExceptionFilter` error mapping in `apps/api`.
- `ai-provider-and-gating`: Complete `LlmProvider` interface contract, shared LLM JSON/Zod response validation helper, deduplicated evidence filtering in `AiDomain`, and `verifiedNumbers` forwarding to `EvidenceGateService`.
- `web-api-transport`: Shared HTTP error parsing in `apps/web/lib`, removal of unused legacy TypeScript interfaces, and aligned `CreateResearchMessageDto` contract in `apps/web/features/research`.

### Modified Capabilities

<!-- No existing OpenSpec capabilities exist yet in openspec/specs/. -->

## Impact

- **`packages/dtos`**: `src/enums.ts`, `src/error-codes.ts`, `src/money.dto.ts`, `src/ai/query-parser.dto.ts`, `src/ai/review-analyzer.dto.ts`, `src/ai/alternative-engine.dto.ts`, `src/ai/research-synthesizer.dto.ts`, `src/research/research.dto.ts`, `package.json`.
- **`apps/api`**: `src/infra/env.ts`, `src/infra/infra.module.ts`, `src/infra/http/configure-app.ts`, `src/infra/http/http-exception.filter.ts`, `src/app.module.ts`, `src/main.ts`, `src/modules/ai/providers/llm-provider.interface.ts`, `src/modules/ai/providers/gemini.provider.ts`, `src/modules/ai/providers/openai-compatible.provider.ts`, `src/modules/ai/domain/ai.domain.ts`, `src/modules/ai/domain/evidence-gate.service.ts`.
- **`apps/web`**: `lib/api-client.ts`, `lib/api-server.ts`, `lib/api-errors.ts`, `features/research/lib/api.ts`, `features/research/hooks/mutations.ts`, `types/index.ts`.
