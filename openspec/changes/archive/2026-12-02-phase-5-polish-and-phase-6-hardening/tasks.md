# Tasks: Phase 5 Polish & Phase 6 Hardening

## 1. Shared DTOs (`packages/dtos`) & Route Constants (`apps/web`)
- [x] Add `StorageStatsResponseSchema` and `StorageStatsResponseDto` to `packages/dtos/src/admin/` and rebuild `@buywise/dtos`.
- [x] Add `ADMIN_STORAGE` to `apps/web/constants/api-routes.ts`.

## 2. Phase 5 UI Polish & Legacy Cleanup (`apps/web`)
- [x] Wire **Save to Watchlist** (`useSaveProduct`) and **Set Alert** (`Dialog` + `AlertForm`) into `ProductDetailClient` (`/p/[slug]`) using `size="sm"` buttons and `EmptyState` / sign-in redirect for `403`.
- [x] Build `<AlternativeCard />`, `<IssueCard />`, and `<ReviewThemeBar />` using `@workspace/ui` (`Card`, `Badge`, `Progress`, `EvidenceChip`, `Money`) with zero custom CSS overrides.
- [x] Replace remaining legacy `space-y-*` classes in `apps/web/app/(marketing)/{privacy,terms}/page.tsx` with `flex flex-col gap-*`.

## 3. Atlas M0 Storage Guard & Alert Evaluation Wiring (`apps/api`)
- [x] Add `AdminStorageRepository`, `AdminStorageService`, and `GET /v1/admin/storage` (`@Roles('admin')`) in `AdminModule` (exporting `AdminStorageService`).
- [x] Import `AdminModule` and `AlertsModule` in `SystemModule` to enforce the 400 MB Atlas M0 ceiling in `POST /internal/jobs/daily` and evaluate alerts in `POST /internal/jobs/tick` without circular dependencies.

## 4. Hardening, Security & Verification
- [x] Add mocked Gemini `429` rate-limit stress test and ingestion → evidence → research integration test in `apps/api`.
- [x] Audit PII/privacy in LLM prompts, `x-internal-secret` guard on `/internal/jobs/*`, `WEB_ORIGIN` CORS, and `next.config.ts` CSP headers.
- [x] Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test` across all packages and update `PLAN.md`.
