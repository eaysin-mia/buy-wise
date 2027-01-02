# buying-preferences Specification

## Purpose

Provides registered users with a complete Buying Preferences settings experience at `/settings/preferences` to configure market defaults, research trade-off priorities, brand preferences, and notification channels.

## Requirements

### Requirement: Buying Preferences form exposes all user preference fields
The `/settings/preferences` page SHALL allow authenticated non-anonymous users to view and edit all fields of `UserPreferenceDto`: `country`, `currency`, `locale`, `budgetSensitivity`, `longevityPreference`, `repairabilityImportance`, `warrantyImportance`, `localSellerPreference`, `premiumPreference`, `preferredBrandIds`, `avoidedBrandIds`, and `notifications` (`inApp`, `email`, `webPush`).

#### Scenario: User loads preferences with existing saved values
- **WHEN** a registered user opens `/settings/preferences` and `GET /v1/me/preferences` returns saved values
- **THEN** every field in the form initializes to the returned server values, including repairability, local seller preference, locale, brand selections, and notification toggles

#### Scenario: User selects a brand in preferred or avoided brands
- **WHEN** a user adds a brand to `preferredBrandIds` that is currently in `avoidedBrandIds` (or vice versa)
- **THEN** the form removes the brand from the opposing list so a brand cannot be both preferred and avoided simultaneously

### Requirement: Base UI Select controls handle clearing to null cleanly
All `<Select>` controls on `/settings/preferences` (`Country`, `Currency`, `Locale`, `Premium pricing stance`) SHALL allow clearing a selection back to `null` ("No preference") without using empty-string sentinel items missing from the `items` map.

#### Scenario: User clears a previously selected Country or Currency
- **WHEN** a user has `BD` selected for `Country` and selects the "No preference" option
- **THEN** the trigger displays the "No preference" placeholder and submits `country: null` on save

### Requirement: Dirty state tracking and save feedback lifecycle
The Buying Preferences form SHALL track whether local form values differ from the last loaded or saved server state, disabling submission when clean and clearing the saved indicator when subsequent edits occur.

#### Scenario: User edits a field after saving preferences
- **WHEN** a user saves preferences (seeing "Preferences saved.") and then toggles `Budget sensitivity`
- **THEN** the "Preferences saved." confirmation clears and the "Save preferences" button becomes enabled

### Requirement: Account-gated access for anonymous or unauthenticated users
When `GET /v1/me/preferences` fails with `403` (`FORBIDDEN`) or `401` (`UNAUTHORIZED`), `/settings/preferences` SHALL render a sign-in prompt directing the user to sign in with a registered account.

#### Scenario: Anonymous user visits Buying Preferences
- **WHEN** an anonymous user navigates to `/settings/preferences` and the API returns `403`
- **THEN** the page renders the sign-in `EmptyState` with a link to `/auth/sign-in`

#### Scenario: Transient API failure when loading preferences
- **WHEN** `GET /v1/me/preferences` fails with a non-auth error (e.g., `500` or network failure)
- **THEN** the page renders `ErrorState` with a retry action that refetches `GET /v1/me/preferences`
