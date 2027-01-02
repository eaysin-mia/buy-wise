# Spec Delta

## ADDED Requirements

### Requirement: User preference persistence for webPush
When a registered user updates `notifications.webPush` via `PUT /v1/me/preferences`, the system SHALL persist the submitted boolean value of `notifications.webPush` in `userPreference` and return the persisted value in both the `PUT` response and subsequent `GET /v1/me/preferences` responses.

#### Scenario: User enables Web Push notifications in Buying Preferences
- **WHEN** a registered user submits `PUT /v1/me/preferences` with `notifications: { email: true, inApp: true, webPush: true }`
- **THEN** the system persists `notifications.webPush: true` in `userPreference` and returns `notifications.webPush: true`

#### Scenario: User disables Web Push notifications in Buying Preferences
- **WHEN** a registered user submits `PUT /v1/me/preferences` with `notifications: { email: true, inApp: true, webPush: false }`
- **THEN** the system persists `notifications.webPush: false` in `userPreference` and returns `notifications.webPush: false`
