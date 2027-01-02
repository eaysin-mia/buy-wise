# web-push-notifications Specification

## Purpose

Enables registered users to subscribe browsers to Web Push (`WEB_PUSH`) notifications and receive preference-intersected price and stock alerts delivered via a swappable push provider port with automatic cleanup of expired endpoints.

## Requirements

### Requirement: Push subscription lifecycle for registered users
The system SHALL allow authenticated non-anonymous users to retrieve the server VAPID public key, list their registered push subscriptions, register or upsert a browser push subscription (`endpoint` and `keys.p256dh`/`keys.auth`), and delete their own push subscriptions.

#### Scenario: Registered user registers a browser push subscription
- **WHEN** an authenticated non-anonymous user submits a valid `PushSubscriptionCreateDto` to `POST /v1/me/push-subscriptions`
- **THEN** the system persists or updates the subscription scoped to `{ userId, endpoint }` and returns `201` with the created `PushSubscriptionDto`

#### Scenario: Anonymous user attempts to register a push subscription
- **WHEN** an anonymous session calls `POST /v1/me/push-subscriptions` or `DELETE /v1/me/push-subscriptions/:id`
- **THEN** the system rejects the request with `403` (`ACCOUNT_REQUIRED`)

### Requirement: Preference-intersected WEB_PUSH alert dispatch
During `tick` alert evaluation, the system SHALL dispatch `WEB_PUSH` notifications only when both the alert's `channels` include `WEB_PUSH` and the user's `notifications.webPush` preference is `true`, delivering to all active `pushSubscription` records for that user.

#### Scenario: User has WEB_PUSH enabled on both alert and preferences
- **WHEN** a `priceAlert` with `channels` containing `WEB_PUSH` triggers for a user whose `userPreference.notifications.webPush` is `true` and who has at least one `pushSubscription`
- **THEN** the system dispatches the push payload through the configured push port and records a `SENT` `WEB_PUSH` notification row

#### Scenario: User disables webPush in preferences
- **WHEN** a `priceAlert` with `channels` containing `WEB_PUSH` triggers for a user whose `userPreference.notifications.webPush` is `false`
- **THEN** the system skips `WEB_PUSH` delivery without calling the push port

### Requirement: Expired push subscription cleanup on 410 Gone
When the push provider reports an expired or unsubscribed endpoint (`410 Gone` or `404 Not Found`), the system SHALL delete that `pushSubscription` record automatically and continue delivering to any remaining valid subscriptions for the user.

#### Scenario: Push provider returns 410 Gone for a stale browser endpoint
- **WHEN** the push adapter returns `EXPIRED_410` for a user's `pushSubscription`
- **THEN** the system deletes that subscription from `pushSubscription` without failing delivery for other active subscriptions

### Requirement: User preference persistence for webPush
When a registered user updates `notifications.webPush` via `PUT /v1/me/preferences`, the system SHALL persist the submitted boolean value of `notifications.webPush` in `userPreference` and return the persisted value in both the `PUT` response and subsequent `GET /v1/me/preferences` responses.

#### Scenario: User enables Web Push notifications in Buying Preferences
- **WHEN** a registered user submits `PUT /v1/me/preferences` with `notifications: { email: true, inApp: true, webPush: true }`
- **THEN** the system persists `notifications.webPush: true` in `userPreference` and returns `notifications.webPush: true`

#### Scenario: User disables Web Push notifications in Buying Preferences
- **WHEN** a registered user submits `PUT /v1/me/preferences` with `notifications: { email: true, inApp: true, webPush: false }`
- **THEN** the system persists `notifications.webPush: false` in `userPreference` and returns `notifications.webPush: false`
