# Tasks

## 1. Shared DTO Contracts (`packages/dtos`)

- [x] 1.1 Define `ActionProposalStatusSchema`, discriminated-union `ProposedActionSchema` (`CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`, `INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, `COMPARE_VARIANTS`), `ActionProposalSchema`, `ConfirmResearchActionSchema`, `ConfirmResearchActionResponseSchema`, and `CancelResearchActionSchema` in `packages/dtos/src/research/research.dto.ts`, attach optional `actionProposal` to `ResearchMessageSchema` and `PostResearchMessageResponseSchema`, and verify `pnpm --filter @buywise/dtos build` and `pnpm --filter @buywise/dtos typecheck` pass.

## 2. AI Action Intent & Slot Extraction (`apps/api/src/modules/ai`)

- [x] 2.1 Add `FollowUpActionExtractionSchema` and `AiService.extractFollowUpAction(...)` accepting only the user prompt and sanitized catalog product names/slugs (never untrusted web snippets, zero DB IDs/writes), and clean up any duplicated or superseded follow-up prompt code in `apps/api/src/modules/ai/`.
- [x] 2.2 Add unit tests in `apps/api/src/modules/ai/__tests__/` verifying structured extraction for alert, preference, save, URL ingest, refresh, compare, and `NONE` fallback on read-only or prompt-injected inputs, and verify `pnpm --filter api test` passes for those specs.

## 3. Research Action Domain, Repository & Preference-First Executor (`apps/api/src/modules/research`)

- [x] 3.1 Implement pure `apps/api/src/modules/research/domain/research-action.rules.ts` (zero NestJS/Mongoose/HTTP imports) for slot validation, preference-conflict detection, `PERCENT_DROP` baseline checks, ambiguous-product detection, and `actionProposal` transition guards, with unit tests in `apps/api/src/modules/research/__tests__/research-action.rules.spec.ts`.
- [x] 3.2 Import `MeModule` and `AlertsModule` into `ResearchModule`, and extend `ResearchMessageDocument`, `ResearchMessageRepository` (atomic `READY_TO_CONFIRM → EXECUTING → EXECUTED` / rollback transition + `idempotencyKey` lookup), and `research.mapper.ts` to persist and return optional `actionProposal`.
- [x] 3.3 Implement `ResearchActionService` (`apps/api/src/modules/research/application/research-action.service.ts`) combining `research-action.rules.ts`, `CatalogService`, `PricesService`, `MeService`, `AlertsService`, and `IngestUrlUseCase` (re-validating all overrides and `SafeFetcher` URLs server-side, saving `preferencePatch` first before executing the primary action).
- [x] 3.4 Wire `ResearchActionService` into `ResearchService.postFollowUpMessage` / `streamFollowUpMessage` (skipping persistence on `AbortSignal` abort), add rate-limited `POST /v1/research/:id/actions/confirm` (`Idempotency-Key` required, `@Session()` + account check for user-state mutations) and `POST /v1/research/:id/actions/cancel` in `ResearchController` + `docs/API_SPEC.md`, and remove any superseded legacy follow-up helpers.
- [x] 3.5 Add unit tests in `apps/api/src/modules/research/__tests__/` covering missing-preference `NEEDS_INPUT`, missing `PERCENT_DROP` baseline, ambiguous product clarification, preference-first `confirmAction`, atomic `409` double-confirm guard, guest `403` gating, `Idempotency-Key` deduplication, and `cancelAction`, and verify `pnpm --filter api test` (including `architecture-boundaries.spec.ts`) passes.

## 4. Interactive Chat Action & Preference UI (`apps/web`)

- [x] 4.1 Add `RESEARCH_ACTION_CONFIRM` and `RESEARCH_ACTION_CANCEL` to `apps/web/constants/api-routes.ts` and add Zod-validated fetchers + `useConfirmResearchAction` / `useCancelResearchAction` mutations in `apps/web/features/research/lib/api.ts` and `hooks/mutations.ts`.
- [x] 4.2 Build `ResearchActionCard` (`apps/web/features/research/components/research-action-card.tsx`) using `@workspace/ui/components/questionnaire`, `Card`, `Badge`, `FieldGroup`, `Button`, `Spinner`, and `GuestUpgradePrompt` for `NEEDS_INPUT`, `READY_TO_CONFIRM` (with editable slots/preference preview), `EXECUTED` (with deep links), and `CANCELLED` states, and render it in `ResearchChat` / `ResearchSessionClient`.
- [x] 4.3 Add component tests in `apps/web/features/research/__tests__/` covering `NEEDS_INPUT` questionnaire submission, `READY_TO_CONFIRM` confirmation/cancellation, guest upgrade prompt gating, and `EXECUTED` receipt links, and verify `pnpm --filter web test` passes.

## 5. Full Workspace Verification

- [x] 5.1 Run `pnpm typecheck && pnpm lint && pnpm test` across the entire monorepo and confirm zero errors before archiving or marking done.
