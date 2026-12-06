# Proposal

## Why

1. **Slow redirect from `/` to `/research/[id]`:** `HomeResearchHero.startResearch()` sequentially awaits `authClient.getSession()`, `authClient.signIn.anonymous()`, and `POST /v1/research`, where `ResearchService.createResearch` synchronously awaits `this.ai.parseQuery(...)` (1.5–6+ seconds) and `QUICK` pipeline execution before returning `202 { id }`.
2. **1-Prompt Guest Limit, Account Linking & Post-Login UX:** Guests currently get `5/hour` (`GUEST_HOURLY_RESEARCH_QUOTA = 5`) and Better Auth's `anonymous()` plugin has no `onLinkAccount` hook, so upgrading to a permanent account would orphan their 1st research session. Additionally, `AuthProvider` defaults `redirectTo` to `/settings/account` instead of `/research`, and an unsent 2nd prompt draft is lost across sign-in.

## What Changes

- **Instant `202` session creation & background `parseQuery`:**
  - `ResearchService.createResearch` creates the `researchSession` immediately in `QUEUED` status (fast DB write + quota/URL check only) and returns `202 { id, status: "QUEUED" }` in <100ms, moving `ai.parseQuery`, `isMetaHelp`, `isOutOfScope`, and `NEEDS_CLARIFICATION` into `ResearchOrchestratorService.runPipeline` (refunding `quotaChargedAt` if `NEEDS_CLARIFICATION`, `META_HELP`, or `OUT_OF_SCOPE`).
  - `HomeResearchHero` prefetches `APP_ROUTES.RESEARCH` on mount and skips redundant `getSession()` calls when client session state is already loaded.
- **1-Prompt Guest Limit + Architecture-Clean Better Auth `onLinkAccount`:**
  - Set `GUEST_HOURLY_RESEARCH_QUOTA = 1` (follow-up Q&A on the 1st session remains available).
  - Add `AuthAccountLinkRegistry` in `apps/api/src/infra/auth/` (zero `infra/ -> modules/` imports) wired into Better Auth's `anonymous({ onLinkAccount })`; `ResearchModule` registers `ResearchService.transferAnonymousUserData(anonymousUserId, newUserId)` on `OnModuleInit` to reassign `researchSession`, `researchReport`, and `researchMessage` records inside `TransactionService.withTransaction(...)`.
- **Seamless Sign-In Upgrade UX (`better-auth-ui`):**
  - Default `AuthProvider` / `auth/[path]/page.tsx` `redirectTo` to `APP_ROUTES.RESEARCH` (respecting safe `redirectTo` query params per `docs/DESIGN.md` §6).
  - Show a reassurance banner on `/auth/sign-in` and `/auth/sign-up` for anonymous guests (_"Your previous research session will be saved to your account"_).
  - Show a clean sign-in/sign-up upgrade prompt on `/` and `/research` when an anonymous guest hits the 1-prompt limit, preserve any unsent 2nd prompt draft in `sessionStorage`, and restore it into `ResearchComposer` upon return.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `research/session-and-orchestration`: Return `202 { id, status: "QUEUED" }` immediately from `POST /v1/research` by moving `parseQuery` into `ResearchOrchestratorService`, enforce `GUEST_HOURLY_RESEARCH_QUOTA = 1`, refund quota on `NEEDS_CLARIFICATION` / `META_HELP` / `OUT_OF_SCOPE`, and transfer guest research records via `AuthAccountLinkRegistry` on Better Auth `onLinkAccount`.
- `web/research-and-discovery-pages`: Prefetch `/research`, skip redundant `getSession()` round-trips, gate the 2nd guest prompt with a sign-in/sign-up card, preserve/restore the unsent draft across `/auth/*`, default post-login `redirectTo` to `/research`, and show the guest-data-saved notice on `/auth/*`.

## Impact

- `apps/api/src/infra/auth/auth-link-registry.ts`, `auth.instance.ts`, `apps/api/src/infra/infra.module.ts`
- `apps/api/src/modules/ai/application/ai.service.ts`
- `apps/api/src/modules/research/application/research.service.ts`, `research-orchestrator.service.ts`, `research.module.ts`, and repositories (`updateUserId` methods)
- `apps/api/src/modules/research/__tests__/research.service.spec.ts` & `research-orchestrator.service.spec.ts`
- `apps/web/components/providers.tsx`, `apps/web/app/(auth)/auth/[path]/page.tsx`
- `apps/web/features/research/components/home-research-hero.tsx`, `research-history-client.tsx`, `research-composer.tsx`
