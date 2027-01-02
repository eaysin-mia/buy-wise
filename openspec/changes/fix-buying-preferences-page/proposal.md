# Proposal

## Why

The `/settings/preferences` ("Buying Preferences") page has end-to-end functional bugs, missing preference fields, and form UX/layout gaps. Specifically, `MeRepository.upsertPreference` hardcodes `webPush: false` on save—silently resetting the Web Push toggle and breaking `alerts/web-push-notifications`—while five persisted DTO fields (`repairabilityImportance`, `localSellerPreference`, `locale`, `preferredBrandIds`, `avoidedBrandIds`) are unexposed in `PreferenceForm`, Base UI `<Select>` `"No preference"` items use empty-string sentinel values outside `items`, and the form lacks dirty-state tracking and consistent width/label formatting.

## What Changes

- **Persist `notifications.webPush` in `MeRepository.upsertPreference`**: Stop hardcoding `webPush: false`; persist `Boolean(input.notifications.webPush)` so Web Push alert preferences actually save and survive reloads.
- **Expose all `UserPreferenceDto` fields in `PreferenceForm`**:
  - Add `repairabilityImportance` and `localSellerPreference` (`LOW` / `MEDIUM` / `HIGH` toggle groups with human-readable labels `Low`, `Medium`, `High`).
  - Add `locale` selector (`No preference`, `English (en)`, `বাংলা (bn)`, `English - Bangladesh (en-BD)`).
  - Add `preferredBrandIds` and `avoidedBrandIds` multi-select/chip pickers backed by `GET /v1/brands` (preventing the same brand from being both preferred and avoided).
- **Fix Base UI `<Select>` placeholder & clear-value handling**: Remove `<SelectItem value="">` sentinel items that are missing from `items`; use a dedicated clear/none sentinel or `items` entry that maps cleanly to `null` without breaking Base UI `SelectValue` label resolution.
- **Improve form state, feedback, and layout consistency**:
  - Track dirty state vs. loaded server data so `Save preferences` is disabled when unchanged and `"Preferences saved."` clears automatically on subsequent edits.
  - Align loading/error/form container widths (`max-w-3xl`) and present the 5 importance `ToggleGroup`s in a clean, scannable layout with helper descriptions and `Low` / `Medium` / `High` labels instead of raw uppercase enum strings.

## Capabilities

### New Capabilities
- `web/buying-preferences`: End-to-end Buying Preferences settings page (`/settings/preferences`), covering full `UserPreferenceDto` editing, brand preference selection, notification channel persistence, Base UI form state/dirty tracking, and account-gated error/empty states.

### Modified Capabilities
- `alerts/web-push-notifications`: Clarify that `PUT /v1/me/preferences` persists `notifications.webPush` rather than overwriting it to `false`, enabling preference-intersected `WEB_PUSH` alert dispatch to function end-to-end from `/settings/preferences`.

## Impact

- **Backend (`apps/api`)**: `apps/api/src/modules/me/repositories/me.repository.ts`, `apps/api/src/modules/me/__tests__/me.service.spec.ts` (and/or repository unit test).
- **Frontend (`apps/web`)**: `apps/web/features/me/components/preference-form.tsx`, `apps/web/features/catalog/` (or `features/me/` brand list query hook if not yet present), `apps/web/app/(app)/settings/preferences/page.tsx`.
- **DTOs (`packages/dtos`)**: No breaking changes; `UserPreferenceSchema` and `UpsertUserPreferenceSchema` in `@buywise/dtos/me` already define all target fields.
