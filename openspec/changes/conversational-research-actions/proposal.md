# Proposal

## Why

Users in `/research/[id]` currently see a read-only refusal when they ask the AI chat to perform actions such as setting a product price alert, saving a product to their watchlist, updating notification preferences, or adding/refreshing a product URL. At the same time, allowing an LLM to write directly to MongoDB is unsafe due to prompt injection from external web pages, hallucinated IDs/prices, and missing auth/idempotency checks. BuyWise needs an industry-standard **Human-in-the-Loop (HITL) slot-filling and confirmation** workflow so users can initiate any supported action from chat—with the AI checking missing preferences/fields, asking only necessary clarifying questions, saving preferences first, and then executing deterministic, authenticated backend services upon confirmation.

## What Changes

- **Typed Action Proposal & Slot-Filling Contracts (`@buywise/dtos/research`):**
  - Add discriminated-union `ProposedActionSchema` supporting `CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`, `INGEST_PRODUCT_URL`, `REFRESH_PRODUCT`, and `COMPARE_VARIANTS`.
  - Add `ActionProposalStateSchema` (`NEEDS_INPUT` | `READY_TO_CONFIRM` | `EXECUTED` | `CANCELLED`), `ActionClarificationSchema` (reusing `ClarificationQuestionSchema`), optional `preferencePatch` (`UpsertUserPreferenceDto`), and execution receipt metadata (`resultUrl`, `summary`, `executedAt`).
  - Attach optional `actionProposal` to `ResearchMessageSchema` and `PostResearchMessageResponseSchema`, and add `ConfirmResearchActionSchema` / `ConfirmResearchActionResponseSchema`.
- **AI Intent & Slot Extraction (`apps/api/src/modules/ai`):**
  - Extend follow-up AI orchestration with strict Zod-validated action-intent extraction (`extractFollowUpAction`) that classifies whether a user message is a read-only Q&A or an action request and extracts candidate slots without inventing `productId`/`variantId` or executing writes.
- **Preference-Aware Slot Checker & Deterministic Action Executor (`apps/api/src/modules/research`):**
  - Import `MeModule` and `AlertsModule` into `ResearchModule`.
  - During `postFollowUpMessage` / `streamFollowUpMessage`, inspect `MeService.getPreferences` (for registered users) and `CatalogService` / `PricesService` to resolve real `variantId`/`productId` and detect missing slots or disabled/unset preferences (e.g., `notifications.email === false` when requesting email alerts, or missing `targetPriceMinor`).
  - If required slots or preferences are missing, persist the assistant message with `actionProposal.status = "NEEDS_INPUT"` and targeted clarification questions; once complete, persist `actionProposal.status = "READY_TO_CONFIRM"` with the exact resolved parameters and any required `preferencePatch`.
  - Add `POST /v1/research/:id/actions/confirm` (`@Session()`, owner-only, rate-limited, `Idempotency-Key` required) and `POST /v1/research/:id/actions/cancel` (`@Session()`, owner-only). Enforce `@Account()` (non-anonymous, email-verified) for user-state mutations (`CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, `SET_USER_PREFERENCE`), re-validate all client overrides server-side, transition `actionProposal.status` atomically (`READY_TO_CONFIRM → EXECUTING → EXECUTED`) to prevent double-execution, save `preferencePatch` via `MeService.updatePreferences` **before** executing the primary action, and persist the `EXECUTED` / `CANCELLED` state on the `researchMessage` document.
- **Architecture, Security & Legacy Cleanup (`AGENTS.md`):**
  - Keep pure slot-validation, preference-conflict detection, and state-transition rules in `apps/api/src/modules/research/domain/research-action.rules.ts` (zero NestJS/Mongoose/HTTP imports).
  - Isolate `extractFollowUpAction` from indirect prompt injection by passing only the user message and sanitized catalog product names/slugs (never untrusted web snippets).
  - Remove any duplicated or superseded follow-up prompt/helper code in `ai` and `research` rather than keeping parallel legacy paths.
- **Interactive Chat Action & Preference Cards (`apps/web/features/research`):**
  - Add `ResearchActionCard` rendered inline inside `ResearchChat` for assistant messages carrying `actionProposal`:
    - `NEEDS_INPUT`: Renders `@workspace/ui/components/questionnaire` (quick-pick options + inline inputs for target price, notification channels, or preference toggles) and submits answers directly as the next chat turn.
    - `READY_TO_CONFIRM`: Renders a human-in-the-loop confirmation card showing any preference update + exact action parameters with **Confirm & Run** and **Cancel** buttons (or `GuestUpgradePrompt` when an anonymous guest requests an account-only action).
    - `EXECUTED` / `CANCELLED`: Renders a compact receipt badge with deep links (`/p/<slug>`, `/watchlist`, `/settings/notifications`, `/compare?variantIds=...`).

## Capabilities

### New Capabilities

<!-- None: extends existing research, AI, DTO, and web research capabilities cleanly. -->

### Modified Capabilities

- `shared-dto-contracts`: Add `ProposedAction`, `ActionProposal`, `ConfirmResearchAction`, and `CancelResearchAction` Zod schemas and attach optional `actionProposal` to `ResearchMessageSchema` and `PostResearchMessageResponseSchema`.
- `ai-provider-and-gating`: Add Zod-validated follow-up action intent & slot extraction (`extractFollowUpAction`) strictly separated from read-only evidence Q&A and with zero DB write access.
- `research/session-and-orchestration`: Add preference-aware slot filling in follow-up messages, `POST /v1/research/:id/actions/confirm` (with `Idempotency-Key`, account gating, and preference-first execution), and `POST /v1/research/:id/actions/cancel`.
- `web/research-and-discovery-pages`: Render `ResearchActionCard` inside `ResearchChat` for `NEEDS_INPUT` slot/preference questionnaires, `READY_TO_CONFIRM` HITL approval cards, guest upgrade prompts, and `EXECUTED` receipt links.

## Impact

- **DTOs (`packages/dtos`):** `packages/dtos/src/research/research.dto.ts` (and `index.ts` exports if needed).
- **Backend (`apps/api`):**
  - `apps/api/src/modules/ai/` (`ai.service.ts`, prompt contract & Zod schema for action extraction).
  - `apps/api/src/modules/research/` (`research.module.ts`, `research.controller.ts`, `research.service.ts`, new `research-action.service.ts`, `research-message.schema.ts`, `research-message.repository.ts`, `research.mapper.ts`).
- **Frontend (`apps/web`):**
  - `apps/web/constants/api-routes.ts` (confirm/cancel action routes).
  - `apps/web/features/research/lib/api.ts`, `hooks/mutations.ts`, `components/research-chat.tsx`, `components/research-session-client.tsx`, and new `components/research-action-card.tsx`.
- **Dependencies & Architecture:** Zero new npm packages required; zero circular module dependencies (`ResearchModule` imports `MeModule` and `AlertsModule`, which do not import `ResearchModule`); preserves `AGENTS.md` 4-layer boundaries and `architecture-boundaries.spec.ts`.
