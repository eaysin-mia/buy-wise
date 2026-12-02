# Proposal: Phase 5 Polish & Phase 6 Hardening

## Why

Phases 0–5 core infrastructure, research UI, watchlist, alerts, notifications, and preferences are implemented. Before launch (`PLAN.md` Phase 5 wrap-up & Phase 6), we need to:
1. Wire **Save to Watchlist** and **Set Alert** (`Dialog` + `AlertForm`) onto `/p/[slug]` (`ProductDetailClient`) and add `<AlternativeCard />`, `<IssueCard />`, and `<ReviewThemeBar />` strictly using `@workspace/ui` (`base-nova`) primitives.
2. Wire `AlertsService.evaluateAlertsForOffer` into `SystemModule` (`POST /internal/jobs/tick`) without introducing circular imports between `PricesModule`, `ListingsModule`, and `AlertsModule`.
3. Add the **Atlas M0 400 MB Storage Guard** (`GET /v1/admin/storage` + `daily` job check) following the strict 4-layer NestJS architecture (`AdminController` → `AdminStorageService` → `AdminStorageRepository` + `@buywise/dtos/admin`).
4. Complete Phase 6 hardening: mocked Gemini `429` stress test, ingestion → evidence → research integration test, security/privacy audits (`x-internal-secret`, `WEB_ORIGIN` CORS, `next.config.ts` CSP, zero PII in LLM prompts), and remove any remaining legacy `space-y-*` / custom CSS overrides.

## What Changes

- **Shared DTOs (`packages/dtos/src/admin/`):** Add `StorageStatsResponseSchema` & `StorageStatsResponseDto` in `@buywise/dtos/admin`.
- **Backend (`apps/api`):**
  - Add `AdminStorageRepository` (`@InjectConnection()` `db.stats()`), `AdminStorageService`, and `GET /v1/admin/storage` (`@Roles('admin')`) in `AdminModule` (exported for `SystemModule`).
  - Wire `AlertsModule` and `AdminModule` into `SystemModule` (`InternalJobsController`) so `POST /internal/jobs/daily` halts ingestion at `>= 400 MB` and `POST /internal/jobs/tick` evaluates `EVALUATE_ALERTS` cleanly with an acyclic module DAG.
  - Add mocked Gemini `429` rate-limit stress test and ingestion → evidence → research integration test; verify PII/privacy and security headers.
- **Frontend (`apps/web`):**
  - Wire `useSaveProduct` + `Dialog` (`AlertForm`) into `ProductDetailClient` (`/p/[slug]`).
  - Build `<AlternativeCard />`, `<IssueCard />`, and `<ReviewThemeBar />` with `@workspace/ui` (`Card`, `Badge`, `Progress`, `EvidenceChip`, `Money`) using `/shadcn` (`base-nova`) rules (no `space-y-*`, no `min-h-*` button overrides, `nativeButton={false}` on `<Link>` triggers).
  - Clean up any remaining legacy `space-y-*` / non-standard overrides (e.g. `(marketing)/{privacy,terms}/page.tsx`).

## Impact

- Affected specs: `web`, `system`
- Affected packages/apps: `packages/dtos`, `apps/api`, `apps/web`, `PLAN.md`
