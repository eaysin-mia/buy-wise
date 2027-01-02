# Tasks

## 1. Backend Preference Persistence Fix

- [x] 1.1 Update `MeRepository.upsertPreference` in `apps/api/src/modules/me/repositories/me.repository.ts` to persist `webPush: Boolean(input.notifications.webPush)` instead of hardcoding `false`, and verify with unit tests in `apps/api/src/modules/me/__tests__/` covering both `webPush: true` and `webPush: false` persistence (`pnpm --filter api test`).
- [x] 1.2 Deduplicate `preferredBrandIds` and `avoidedBrandIds` (stripping any overlapping ID from `avoidedBrandIds`) in `MeService.upsertPreferences` (`apps/api/src/modules/me/application/me.service.ts`) and verify with unit tests in `apps/api/src/modules/me/__tests__/me.service.spec.ts` (`pnpm --filter api test`).

## 2. Frontend Brand Data & Select Controls

- [x] 2.1 Reuse `useBrands` from `apps/web/features/catalog/hooks/queries.ts` in `PreferenceForm` (no duplicate fetcher/hook) and verify `pnpm --filter web typecheck` passes.
- [x] 2.2 Fix Base UI `<Select>` controls in `apps/web/features/me/components/preference-form.tsx` (`Country`, `Currency`, `Locale`, `Premium pricing stance`) to map `"__none__"` ↔ `null` inside `items` instead of `<SelectItem value="">`, and verify selecting "No preference" displays the placeholder and submits `null`.

## 3. Complete PreferenceForm Fields, Dirty State & Layout

- [x] 3.1 Expose `locale`, `repairabilityImportance`, `localSellerPreference`, `preferredBrandIds`, and `avoidedBrandIds` in `apps/web/features/me/components/preference-form.tsx`, enforcing mutual exclusion between preferred and avoided brands and rendering human-readable `Low` / `Medium` / `High` labels on all five importance `ToggleGroup`s.
- [x] 3.2 Add dirty-state tracking (disabling `Save preferences` when clean and clearing `"Preferences saved."` on subsequent edits), handle both `401` and `403` in the sign-in `EmptyState`, add `onRetry` + `isRetrying` to `ErrorState`, and align loading, error, and form containers to `max-w-3xl`.

## 4. Verification

- [x] 4.1 Run `pnpm typecheck`, `pnpm lint`, and `pnpm --filter api test` across affected workspaces and confirm all checks pass with zero errors.
