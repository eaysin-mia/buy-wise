# Tasks

## 1. Backend Fast-Redirect Pipeline & Guest Quota

- [x] 1.1 Update `GUEST_HOURLY_RESEARCH_QUOTA = 1` in `apps/api/src/modules/ai/application/ai.service.ts` and update affected unit tests (`research.service.spec.ts`).
- [x] 1.2 Move `ai.parseQuery`, `isMetaHelp`, `isOutOfScope`, and `NEEDS_CLARIFICATION` evaluation from `ResearchService.createResearch` into `ResearchOrchestratorService.runPipeline` (clearing `quotaChargedAt` on `NEEDS_CLARIFICATION`, `META_HELP`, or `OUT_OF_SCOPE`) so `POST /v1/research` returns `202 { id, status: "QUEUED" }` immediately; update `research.service.spec.ts` and `research-orchestrator.service.spec.ts` and run `pnpm --filter api test`.

## 2. Architecture-Clean Better Auth `anonymous` Account Linking

- [x] 2.1 Add `AuthAccountLinkRegistry` in `apps/api/src/infra/auth/auth-link-registry.ts`, provide/export it from `InfraModule`, and wire it into `anonymous({ onLinkAccount })` in `apps/api/src/infra/auth/auth.instance.ts`.
- [x] 2.2 Add `reassignUser(fromUserId, toUserId, tx)` on `ResearchSessionRepository`, `ResearchReportRepository`, and `ResearchMessageRepository`, expose `ResearchService.transferAnonymousUserData`, and register it with `AuthAccountLinkRegistry` in `ResearchModule.onModuleInit()`; add unit tests and verify `architecture-boundaries.spec.ts` passes.

## 3. Frontend Prefetch, Post-Login Redirect, Draft Preservation & Guest Gate

- [x] 3.1 Update `AuthProvider` (`apps/web/components/providers.tsx`) default `redirectTo` to `APP_ROUTES.RESEARCH`, pass `redirectTo` cleanly in `apps/web/app/(auth)/auth/[path]/page.tsx`, and render a guest-data-saved notice when `session?.user.isAnonymous` is true.
- [x] 3.2 Prefetch `APP_ROUTES.RESEARCH` on mount in `HomeResearchHero` and skip redundant `authClient.getSession()` calls when client session state is already loaded.
- [x] 3.3 Save unsent 2nd-prompt drafts in `sessionStorage` when an anonymous guest hits the 1-prompt gate (`429 AI_QUOTA_EXCEEDED` or proactive guest check) in `HomeResearchHero` / `ResearchHistoryClient`, render a sign-in / create-account card linking to `/auth/sign-in?redirectTo=...` and `/auth/sign-up?redirectTo=...`, and restore the draft in `ResearchComposer` on return.

## 4. Verification

- [x] 4.1 Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` across the workspace to confirm zero regressions.
