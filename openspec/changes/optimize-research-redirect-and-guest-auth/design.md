# Design

## Context

Currently on `/`, submitting a prompt awaits `authClient.getSession()`, `authClient.signIn.anonymous()`, and `POST /v1/research`, where `ResearchService.createResearch` synchronously awaits `this.ai.parseQuery(...)` (1.5–6+ seconds) before returning `202 { id }`. Meanwhile, Better Auth's `anonymous()` plugin has no `onLinkAccount` hook, `GUEST_HOURLY_RESEARCH_QUOTA` is `5`, and `AuthProvider` defaults `redirectTo` to `APP_ROUTES.ACCOUNT`. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**

- Reduce `POST /v1/research` response latency to <100ms by moving `ai.parseQuery` into `ResearchOrchestratorService.runPipeline()`.
- Enforce a 1-prompt anonymous guest limit (`GUEST_HOURLY_RESEARCH_QUOTA = 1`) while keeping follow-up Q&A on that 1st session working and transferring all guest research records on Better Auth account linking without violating `infra/ -> modules/*` boundaries.
- Deliver seamless post-login UX: default `redirectTo` to `/research`, preserve unsent 2nd-prompt drafts in `sessionStorage`, and show a data-preservation notice to anonymous guests on `/auth/*`.

**Non-Goals:**

- Changing Better Auth's `@better-auth/mongo-adapter` or manually mutating Better Auth's `user`/`session`/`account` collections.
- Blocking guest access on the 1st prompt (`docs/PRD.md` §3.1).

## Decisions

1. **Move `ai.parseQuery` into `ResearchOrchestratorService.runPipeline()`**
   - _Rationale:_ `createResearch` only performs idempotency lookup, `normalizeLeadingSlashCommand`, URL syntax check, quota check, and `QUEUED` insert. Moving `parseQuery` to Stage 0 of `runPipeline` eliminates the 1.5–6s block before redirecting `/` → `/research/[id]`.
   - _Quota safety:_ If background `parseQuery` yields `NEEDS_CLARIFICATION`, `META_HELP`, or `OUT_OF_SCOPE`, `runPipeline` clears `quotaChargedAt` on the session so the guest's 1 free prompt is preserved.

2. **`AuthAccountLinkRegistry` in `InfraModule` + `ResearchModule` registration**
   - _Rationale:_ `AGENTS.md` forbids `infra/` from importing `modules/*`. Defining a small `AuthAccountLinkRegistry` in `apps/api/src/infra/auth/auth-link-registry.ts` lets `auth.instance.ts` invoke registered handlers inside `anonymous({ onLinkAccount })`, while `ResearchModule.onModuleInit()` registers `ResearchService.transferAnonymousUserData(anonymousUserId, newUserId)` using `TransactionService.withTransaction(...)` and `Research*Repository.reassignUser(...)`.

3. **Post-login `redirectTo`, draft preservation, and `better-auth-ui` integration**
   - _Rationale:_ Update `AuthProvider` in `apps/web/components/providers.tsx` to `redirectTo={APP_ROUTES.RESEARCH}` (and pass `getSafeRedirectTo(redirectTo)` from `auth/[path]/page.tsx` when present). Store unsent drafts in `sessionStorage` (`buywise:pending_research_draft`) when a guest hits the 1-prompt gate and restore them in `ResearchComposer` on return. Show a subtle notice on `/auth/sign-in` & `/auth/sign-up` when `session?.user.isAnonymous` is true.

## Risks / Trade-offs

- **Background `parseQuery` latency on `/research/[id]`:** Ambiguous queries briefly show `ResearchProgress` (~2s poll) before transitioning to `ResearchClarificationCard`.
- **Guest quota bypass via clearing cookies:** Standard anonymous-cookie behavior; backend enforces `1/hour` per anonymous `userId`, and rate-limiting guards against abuse.
