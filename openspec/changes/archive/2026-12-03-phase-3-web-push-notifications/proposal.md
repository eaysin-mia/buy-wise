# Proposal: Phase 3 Web Push Notifications (`WEB_PUSH`)

## Why

Phase 2 price alerts currently support `EMAIL` (Brevo) and `IN_APP` notifications, while `WEB_PUSH` is explicitly rejected at validation time (`UpsertUserPreferenceSchema`, `CreatePriceAlertSchema`, `UpdatePriceAlertSchema`) and skipped in `intersectNotificationChannels`. Enabling `WEB_PUSH` completes the remaining Phase 3 notification channel in `PLAN.md` so registered users receive real-time browser push notifications when tracked prices drop or products come back in stock—without vendor lock-in.

## What Changes

- **Shared DTOs (`@buywise/dtos`):**
  - Remove the Phase 2 `.refine()` blocks that reject `WEB_PUSH` in `CreatePriceAlertSchema` / `UpdatePriceAlertSchema` and `notifications.webPush: true` in `UpsertUserPreferenceSchema`.
  - Add `PushSubscriptionCreateSchema`, `PushSubscriptionSchema`, `PushSubscriptionListResponseSchema`, and `VapidPublicKeyResponseSchema` (in `@buywise/dtos/me` or `@buywise/dtos/alerts`), exporting all `z.infer` types.
- **Backend (`apps/api`):**
  - Add optional `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and `PUSH_PROVIDER` (`'VAPID'`) env variables to `infra/env.ts` (validated with Zod).
  - Add `pushSubscription` Mongoose schema & repository (`modules/alerts/repositories/push-subscription.*`) with unique `{ userId: 1, endpoint: 1 }` index and owner-scoped queries.
  - Implement Port + Adapter + Factory in `modules/alerts/push/`:
    - `ALERT_PUSH_PORT` (`AlertPushPort`) Symbol token and normalized domain error/result types.
    - `VapidWebPushAdapter` leaf adapter using `web-push`, injecting only `ConfigService<ApiEnv, true>`.
    - `createAlertPushPort` factory with exhaustive `never`-checked `switch` on `PUSH_PROVIDER`.
  - Update `intersectNotificationChannels` in `alerts.rules.ts` and `AlertsService` to dispatch `WEB_PUSH` notifications alongside `EMAIL` and `IN_APP` on `tick` job evaluation, and delete expired subscriptions on `410 Gone` / `404`.
  - Expose authenticated `GET /v1/me/push-subscriptions`, `GET /v1/me/push-subscriptions/vapid-key`, `POST /v1/me/push-subscriptions`, and `DELETE /v1/me/push-subscriptions/:id` endpoints (enforcing `AccountRequiredError` for anonymous users).
- **Frontend (`apps/web`):**
  - Add `apps/web/public/sw.js` service worker for `push` display and `notificationclick` navigation.
  - Add `API_ROUTES` entries, Zod-parsed transport functions in `features/me/lib/api.ts`, and TanStack Query v5 hooks in `features/me/hooks/`.
  - Enable the Web Push toggle and browser permission/subscription flow in `/settings/preferences` and `/settings/notifications`, and include `WEB_PUSH` in the alert channel selector (`AlertForm`).
- **Roadmap (`PLAN.md`):**
  - Check off `WEB_PUSH` (`PLAN.md` line 113) once verified.

## Capabilities

### New Capabilities
- `alerts/web-push-notifications`: End-to-end Web Push (`WEB_PUSH`) subscription management, Port + Adapter + Factory VAPID delivery, preference-intersected alert dispatch, and `410 Gone` subscription cleanup.

### Modified Capabilities
- `shared-dto-contracts`: Allow `WEB_PUSH` in alert schemas and `notifications.webPush: true` in preference schemas, and add push subscription DTO contracts.
- `web`: Add service worker (`public/sw.js`), push subscription controls in `/settings/preferences` and `/settings/notifications`, and `WEB_PUSH` channel selection in `AlertForm`.

## Impact

- **Packages:** `packages/dtos` (`@buywise/dtos/alerts`, `@buywise/dtos/me`)
- **Backend:** `apps/api` (`infra/env.ts`, `modules/alerts/*`, `modules/me/*`, `web-push` dependency)
- **Frontend:** `apps/web` (`public/sw.js`, `constants/api-routes.ts`, `features/me/*`, `features/alerts/*`, `app/(app)/settings/{notifications,preferences}/`)
- **Docs/Tracking:** `PLAN.md`, `AGENTS.md` (if Phase 2 note is updated)
