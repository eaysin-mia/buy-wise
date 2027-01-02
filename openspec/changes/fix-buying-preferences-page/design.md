# Design

## Context

See `proposal.md` for motivation and `specs/` for observable requirements.
Currently:

1. `apps/api/src/modules/me/repositories/me.repository.ts` hardcodes `webPush: false` when building `setFields.notifications` during `upsertPreference`, even though `alerts/web-push-notifications` and `PreferenceForm` already support `notifications.webPush`.
2. `packages/dtos/src/me/me.dto.ts` (`UserPreferenceSchema` / `UpsertUserPreferenceSchema`) already defines `locale`, `repairabilityImportance`, `localSellerPreference`, `preferredBrandIds`, and `avoidedBrandIds`, and `apps/api/src/modules/research/domain/research-action.rules.ts` already consumes them, but `apps/web/features/me/components/preference-form.tsx` omits all five.
3. `PreferenceForm` uses `<SelectItem value="">No preference</SelectItem>` while `COUNTRY_ITEMS`, `CURRENCY_ITEMS`, and `PREMIUM_ITEMS` omit `""`, and uses `max-w-5xl` for the form vs. `max-w-2xl` for loading/error states.

## Goals / Non-Goals

**Goals:**

- Fix `MeRepository.upsertPreference` so `notifications.webPush` persists accurately.
- Expose all `UserPreferenceDto` fields in `PreferenceForm` using existing `@workspace/ui` primitives (`Select`, `ToggleGroup`, `Switch`, `Combobox` or multi-select popover/chips) and `@buywise/dtos/me` contracts.
- Fix Base UI `<Select>` clear-to-null behavior, human-readable importance labels (`Low` / `Medium` / `High`), dirty-state tracking, and container width consistency (`max-w-3xl`).

**Non-Goals:**

- Modifying `@buywise/dtos/me` schemas or `userPreference` MongoDB schema (all fields already exist).
- Changing `apps/api/src/modules/alerts/` push dispatch logic (already implemented per `alerts/web-push-notifications`).

## Decisions

1. **Persist `input.notifications.webPush` in `MeRepository.upsertPreference`:**
   - Replace `webPush: false` with `webPush: Boolean(input.notifications.webPush)`.
   - _Rationale:_ Minimal, backwards-compatible fix that unblocks `alerts/web-push-notifications` without schema changes.
2. **Base UI `<Select>` clear sentinel (`"__none__"`):**
   - Include `"__none__": "No preference"` in the `items` map (or map `"__none__"` ↔ `null` in `value` and `onValueChange`) instead of `value=""`, so Base UI `SelectValue` always resolves a valid item label when cleared.
   - _Alternative considered:_ Separate clear icon button next to `<Select>`; rejected to keep the dropdown UX uniform and keyboard-accessible.
3. **Brand preference picker reusing `useBrands` (`GET /v1/brands`) & backend normalization:**
   - Reuse `useBrands` from `apps/web/features/catalog/hooks/queries.ts` (already Zod-validated via `API_ROUTES.BRANDS`) and render `preferredBrandIds` and `avoidedBrandIds` as compact searchable/selectable brand chips (or `Popover` + `Command` multi-select), enforcing mutual exclusion between preferred and avoided lists on change.
   - In `MeService.upsertPreferences` (`apps/api/src/modules/me/application/me.service.ts`), deduplicate `preferredBrandIds` and `avoidedBrandIds` and strip any overlapping ID from `avoidedBrandIds` so API callers cannot persist contradictory brand preferences.
   - _Alternative considered:_ Creating a new brand fetcher in `features/me/` or using free-text brand names; rejected to avoid duplicating catalog transport code and because `UserPreferenceSchema` requires `ObjectIdStringSchema[]` brand IDs.
4. **Form dirty tracking, error recovery & layout:**
   - Compute `isDirty` by comparing current state against the normalized `prefsQuery.data` snapshot; reset `saveMutation.reset()` (or track a local dirty flag) whenever any field changes after a successful save.
   - Handle both `401` and `403` in the sign-in `EmptyState`, and pass `onRetry={() => void prefsQuery.refetch()}` + `isRetrying={prefsQuery.isFetching}` to `ErrorState`.
   - Unify loading, error, empty, and form containers at `max-w-3xl` and arrange the 5 importance `ToggleGroup`s in a responsive 2-column grid with `Low` / `Medium` / `High` labels.

## Risks / Trade-offs

- **Large brand catalog in `GET /v1/brands`** → Keep the brand picker searchable (`CommandInput` / filter) and cap selections per `UpsertUserPreferenceSchema` (`.max(50)`), showing a graceful fallback if the brand list fails to load so the rest of the preferences form remains usable.
- **Existing `me.service.spec.ts` / `me.repository` test coverage** → Add explicit unit test assertions for `notifications.webPush: true` persistence and clearing scalar fields to `null`.
