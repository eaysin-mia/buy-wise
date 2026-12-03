# Spec Delta

## ADDED Requirements

### Requirement: Service worker and browser push subscription controls
`apps/web` SHALL serve `/sw.js` to display Web Push payloads and handle click navigation, and SHALL compose `<NotificationAlert />`, `Button` (`size="sm"`), `Switch`, and `Checkbox` (`AlertForm`) using `@workspace/ui` primitives so registered users can manage browser push subscriptions on `/settings/notifications` and `/settings/preferences`.

#### Scenario: User enables Web Push notifications in settings
- **WHEN** an authenticated non-anonymous user enables Web Push via `<NotificationAlert />` in `/settings/notifications` or the `Switch` in `/settings/preferences` and grants browser notification permission
- **THEN** the web app registers `/sw.js`, subscribes via `pushManager.subscribe` using the server VAPID public key, and persists the subscription via `POST /v1/me/push-subscriptions`

#### Scenario: Browser blocks or lacks push permission
- **WHEN** `Notification.permission` is `"denied"` or PushManager is unsupported in the current browser
- **THEN** `/settings/notifications` and `/settings/preferences` render a `<NotificationAlert />` (`variant="warning"`) explaining the browser state without throwing unhandled errors

#### Scenario: User selects WEB_PUSH channel in AlertForm
- **WHEN** a user opens `AlertForm` on a product page or watchlist
- **THEN** `WEB_PUSH` is selectable alongside `IN_APP` and `EMAIL`
