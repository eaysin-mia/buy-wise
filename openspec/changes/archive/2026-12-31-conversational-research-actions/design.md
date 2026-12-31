# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope. Currently:
- `ResearchService.postFollowUpMessage` and `streamFollowUpMessage` call `AiService.answerFollowUp` / `streamFollowUpAnswer`, which are strictly read-only Q&A handlers over session evidence.
- `MeModule` (`MeService` for `userPreference` and `savedProduct`) and `AlertsModule` (`AlertsService` for `priceAlert`, where alert delivery intersects `priceAlert.channels` with `userPreference.notifications`) are already implemented and exported, and neither imports `ResearchModule`.
- `CatalogModule` (`CatalogService.ensureAutoCatalogProduct`, `claimProductRefreshLease`, `searchActiveProducts`) and `MatchingModule` (`IngestUrlUseCase`) are already imported by `ResearchModule`.
- The UI already has `@workspace/ui/components/questionnaire`, `GuestUpgradePrompt`, `Bubble`, `Card`, `FieldGroup`, and `ResearchChat` inside `MessageScroller`.

## Goals / Non-Goals

**Goals:**
- Support initiating all core user & catalog actions (`CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`, `INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, `COMPARE_VARIANTS`) from `/research/[id]` follow-up prompts.
- Enforce industry-standard Human-in-the-Loop (HITL) slot filling and confirmation: ask only necessary clarifying questions when parameters or `userPreference` settings are missing, save `userPreference` first, and execute deterministic NestJS services only after explicit user confirmation.
- Keep `packages/dtos`, `apps/api`, and `apps/web` strictly within `AGENTS.md` 4-layer boundaries.

**Non-Goals:**
- Giving the LLM direct MongoDB read/write access or arbitrary code/query execution.
- Replacing dedicated forms (`/settings/preferences`, `AlertForm` on `/p/[slug]`, `/watchlist`) — conversational action cards complement them and reuse the same backend services.
- Executing multi-step autonomous background writes without user confirmation.

## Decisions

### 1. Two-Phase HITL Action Proposal + Deterministic Confirmation Endpoint
- **Choice:** Separate **intent/slot extraction** (`AiService.extractFollowUpAction` → `ActionProposal` persisted on `researchMessage`) from **execution** (`POST /v1/research/:id/actions/confirm`).
- **Rationale:** Matches the industry-standard HITL tool-approval pattern (e.g., Vercel AI SDK `needsApproval`, OpenAI/Anthropic gated tool execution). Untrusted evidence text can never silently trigger a write, and the LLM never invents `variantId` or `productId` because `ResearchActionService` resolves them against `CatalogService` and session `productIds` before presenting `READY_TO_CONFIRM`.
- **Alternatives considered:** Auto-executing writes inside `POST /v1/research/:id/messages` directly from LLM output (rejected: vulnerable to prompt injection, accidental writes, and unverified parameters).

### 2. Preference-Aware Slot Filling & Preference-First Execution
- **Choice:** `ResearchActionService` inspects `MeService.getPreferences(userId)` whenever an action involves notifications, country, currency, or shopping priorities. If required preferences are unset or conflict with the requested action (e.g., requesting `EMAIL` alerts when `userPreference.notifications.email === false`), `actionProposal.status` is set to `NEEDS_INPUT` with targeted `ClarificationQuestionDto` items (or bundles `preferencePatch` into `READY_TO_CONFIRM` for explicit confirmation). On `confirm`, `MeService.updatePreferences` runs **before** `AlertsService.createAlert` / `MeService.saveProduct`.
- **Rationale:** Guarantees `AlertsService` channel intersection (`priceAlert.channels ∩ userPreference.notifications`) works as expected on the very first alert without forcing the user to leave `/research/[id]` and hunt through `/settings/preferences`.

### 3. SSE Streaming Compatibility via `done` Payload
- **Choice:** Keep `POST /v1/research/:id/messages/stream` emitting `delta` text chunks and include the persisted `assistantMessage` (with optional `actionProposal`) in the existing `done` event (`PostResearchMessageResponseDto`).
- **Rationale:** Avoids breaking the `ResearchStreamEventSchema` contract while letting `ResearchChat` render `ResearchActionCard` immediately when the stream completes.

### 4. Role & Guest Handling (`@Session()` vs `@Account()`)
- **Choice:** `POST /v1/research/:id/actions/confirm` uses `@Session()` at the controller boundary so session-safe actions (`INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, `COMPARE_VARIANTS`) work for guests, while `ResearchActionService` enforces `!actor.isAnonymous` (throwing `403` / account-required domain error) for `CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, and `SET_USER_PREFERENCE`. On the frontend, `ResearchActionCard` shows `GuestUpgradePrompt` when `requiresAccount && clientSession?.user.isAnonymous`.
- **Rationale:** Preserves `API_SPEC.md` §7 (`ACCOUNT` auth for `/v1/me/*`) while allowing guests to preview what the assistant prepared and sign in without losing the session.

### 5. Idempotency, Atomic Concurrency Lock & Server-Side Re-Validation
- **Choice:** Require `Idempotency-Key` on `POST /v1/research/:id/actions/confirm` and use an atomic MongoDB `findOneAndUpdate` transition in `ResearchMessageRepository` (`READY_TO_CONFIRM` → `EXECUTING` → `EXECUTED`, rolling back `EXECUTING` → `READY_TO_CONFIRM` if execution fails). Re-validate all client `actionOverrides` and `preferencePatch` server-side (`CatalogService` active check, `PricesService` baseline check for `PERCENT_DROP`, `SafeFetcher` domain/SSRF validation for `INGEST_PRODUCT_URL`, and `RateLimitGuard` on `confirm`).
- **Rationale:** Prevents double-click races, cross-session tampering, SSRF, and invalid `PERCENT_DROP` creation.

### 6. Pure Domain Layer, Prompt-Injection Isolation & Legacy Cleanup
- **Choice:** Place all pure slot-checking, preference-conflict detection, money-minor normalization, and state-transition rules in `apps/api/src/modules/research/domain/research-action.rules.ts` (zero NestJS/Mongoose/HTTP imports). Pass **only** the user prompt and sanitized session product names/slugs into `AiService.extractFollowUpAction` (never untrusted external snippets), skip persisting `actionProposal` if SSE streaming is aborted (`AbortSignal`), and remove any duplicated/superseded follow-up prompt or helper code.

## Risks / Trade-offs

- **Extra LLM latency on follow-up turns** → Run action-intent extraction only when heuristic/prompt gating detects an action or preference request (or keep the extraction prompt lightweight with `temperature: 0`), falling back cleanly to normal read-only Q&A if extraction fails.
- **Ambiguous product references in follow-up chat** → Resolve against `session.productIds` first, then `CatalogService.searchActiveProducts`; if still ambiguous, ask a `SINGLE_SELECT` clarification question listing the candidate products instead of guessing.
- **Partial failure between `preferencePatch` and primary action** → Persist `preferencePatch` first (idempotent upsert), and only mark `actionProposal.status = "EXECUTED"` after the primary action succeeds; if the primary action fails, keep `READY_TO_CONFIRM` and surface the `ErrorState` so the user can retry.
