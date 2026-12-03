# Design: Phase 5 Polish & Phase 6 Hardening

## Architectural Constraints (`AGENTS.md`, `/nestjs`, `/shadcn`)

1. **Acyclic NestJS Module DAG & 4-Layer Separation (`apps/api`):**
   - `AdminModule` owns `AdminStorageRepository` (uses `@InjectConnection()` to read `connection.db.stats()` — Mongoose types stay strictly inside `repositories/`), `AdminStorageService`, and `GET /v1/admin/storage` (`@Roles('admin')`, typed with `StorageStatsResponseDto` from `@buywise/dtos/admin`). `AdminModule` exports `AdminStorageService`.
   - `SystemModule` imports `AdminModule` and `AlertsModule` (top-level orchestration layer; zero `repositories/` imports in `system/`) so `PricesModule`/`ListingsModule` never import `AlertsModule` (preventing circular dependencies).
   - `InternalJobsController` checks `AdminStorageService.isStorageLimitReached()` in `daily` and delegates alert evaluation in `tick`.

2. **Strict TypeScript & Zod Boundary Validation:**
   - Define `StorageStatsResponseSchema` / `StorageStatsResponseDto` in `packages/dtos/src/admin/` first (`@buywise/dtos/admin`).
   - Zero `any`, unsafe `as` casts, `!`, or `@ts-*` in `apps/api` or `apps/web`.

3. **`shadcn` (`base-nova`) & `@workspace/ui` Rules (`apps/web`):**
   - Compose `Card`, `Badge`, `Progress`, `Dialog`, `Button` (`size="sm"` / default, `nativeButton={false}` on `<Link>` triggers, `data-icon`), and `Empty` without custom CSS overrides or `space-y-*`.
   - Keep `packages/ui` untouched as a pure leaf package.
   - Use `API_ROUTES` and `APP_ROUTES` constants everywhere; use TanStack Query v5 `queryOptions()` inference without manual generics.
