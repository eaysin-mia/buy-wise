# Tasks

## 1. Shared DTOs & Enum Contracts (`packages/dtos`)

- [x] 1.1 Update `packages/dtos/src/error-codes.ts` to define `ErrorCodeSchema = z.enum([...])` and derive `ErrorCode` + `type ErrorCode` from it; verify `pnpm --filter @buywise/dtos build` and `typecheck` pass.
- [x] 1.2 Add `.max(20)` bounds to `evidenceIds` in `packages/dtos/src/ai/review-analyzer.dto.ts` and `packages/dtos/src/ai/alternative-engine.dto.ts`, and export inferred DTO types (`ParsedRequirementDto`, `ParsedPriorityDto`, `FitItemBadgeDto`, `ProductFitDto`, `ReportSectionDraftDto`) in `query-parser.dto.ts` and `research-synthesizer.dto.ts`; verify `pnpm --filter @buywise/dtos build` passes.
- [x] 1.3 Extract `CountryCodeSchema` and `CurrencyCodeSchema` in `packages/dtos/src/enums.ts`, reuse them across `money.dto.ts`, `query-parser.dto.ts`, `alternative-engine.dto.ts`, and `research.dto.ts`, and align `typescript` and `@types/node` devDependency versions across `packages/dtos`, `apps/api`, and `apps/web`; verify `pnpm --filter @buywise/dtos build` and `pnpm typecheck` pass.

## 2. API Infrastructure & Typed Environment (`apps/api/src/infra`, `app.module.ts`, `main.ts`)

- [x] 2.1 Add optional `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` to `apiEnvSchema` in `apps/api/src/infra/env.ts`, export a typed `API_ENV` token in `infra.module.ts` to eliminate the manual 14-field `readApiEnv()` helper, and update `app.module.ts` (`ObserveModule.forRootAsync`), `main.ts` (`PORT`, `WEB_ORIGIN` from `ConfigService`), and `configure-app.ts` to remove raw `process.env` reads; verify `pnpm --filter api typecheck` passes.
- [x] 2.2 Refactor `apps/api/src/infra/http/http-exception.filter.ts` to use a `STATUS_TO_ERROR_CODE` lookup record and `ErrorCodeSchema.safeParse` so `code` is strictly typed as `ErrorCode`; add or run unit tests verifying status-to-code mapping and invalid-code fallback.

## 3. AI Providers, Domain & Evidence Gate (`apps/api/src/modules/ai`)

- [x] 3.1 Add `isConfigured(): boolean` to `LlmProvider` in `llm-provider.interface.ts`, align `OpenAiCompatibleProvider.embed(_texts: string[])`, and extract `parseAndValidateLlmJson()` to deduplicate JSON parsing and Zod validation in `GeminiProvider` and `OpenAiCompatibleProvider`; verify `llm-router.service.spec.ts` passes.
- [x] 3.2 Extract `filterItemsByEvidence()` in `AiDomain` to remove 4x repetition in `analyzeReviews()`, forward optional `verifiedNumbers` in `synthesizeReport()` and `answerFollowUp()`, and consolidate `filterEvidenceIds()` in `EvidenceGateService`; verify `evidence-gate.service.spec.ts` passes.

## 4. Web API Transport & Research Contract Alignment (`apps/web`)

- [x] 4.1 Extract `parseApiErrorResponse()` in `apps/web/lib/api-errors.ts` using `ErrorCodeSchema` and `ErrorCode.INTERNAL_ERROR` from `@buywise/dtos`, and use it in both `api-client.ts` and `api-server.ts`; verify `pnpm --filter web typecheck` passes.
- [x] 4.2 Fix `askResearchFollowUp()` in `apps/web/features/research/lib/api.ts` and `useResearchFollowUp()` in `apps/web/features/research/hooks/mutations.ts` to accept and send `CreateResearchMessageDto` (`{ content, productIds?, variantIds? }`) instead of `{ question }`, and remove unused legacy interfaces in `apps/web/types/index.ts`; verify `pnpm --filter web typecheck && pnpm --filter web lint` pass.

## 5. End-to-End Workspace Verification

- [x] 5.1 Run `pnpm typecheck && pnpm lint && pnpm test` and `rm -rf apps/web/.next && pnpm build` from the repository root and confirm all checks pass with zero errors or warnings.
