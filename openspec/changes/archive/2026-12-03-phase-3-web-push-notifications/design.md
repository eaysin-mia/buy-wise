# Design: Phase 3 Web Push Notifications (`WEB_PUSH`)

## Context

`BuyWise` currently delivers Phase 2 alerts via `EMAIL` (Brevo via `ALERT_EMAIL_PORT`) and `IN_APP` (`Notification` MongoDB collection). `WEB_PUSH` is already present in `NotificationChannelSchema`, while `UpsertUserPreferenceSchema`, `CreatePriceAlertSchema`, `UpdatePriceAlertSchema`, and `intersectNotificationChannels` explicitly block or skip it for Phase 2 (see `proposal.md` for motivation).

All external capabilities in `apps/api` follow the **Port + Adapter + Factory** rule in `AGENTS.md`: a `Symbol` port token in the owning module, leaf adapters injecting only `ConfigService<ApiEnv, true>` (and `SafeFetcher` when fetching external URLs), and module-level wiring via `useExisting` or `useFactory` with an exhaustive `never`-checked `switch`.

## Goals / Non-Goals

**Goals:**
- Support standard Web Push (`VAPID`) delivery via `web-push` behind a swappable `ALERT_PUSH_PORT` (`AlertPushPort`) so additional providers (e.g., FCM, OneSignal) can be added via `PUSH_PROVIDER` without changing `AlertsService` or `alerts.rules.ts`.
- Persist browser `pushSubscription` records in MongoDB with `{ userId, endpoint }` uniqueness and automatic `410 Gone` / `404` cleanup.
- Enforce registered-user authentication (`AccountRequiredError` for anonymous users) on push subscription management endpoints.
- Provide a clean, zero-dependency service worker (`apps/web/public/sw.js`) and `@workspace/ui`-compliant subscription controls in `/settings/preferences`, `/settings/notifications`, and `AlertForm`.

**Non-Goals:**
- Multi-provider active fallback routing for push (single active `PUSH_PROVIDER` selected at boot via `useFactory`, matching `SEARCH_PROVIDER`).
- Native mobile push (APNs/FCM native SDKs) or third-party push SaaS integrations in this change (only the `VAPID` adapter is implemented now; `PUSH_PROVIDER` makes future providers trivial).
- Rich action buttons or background sync in `sw.js` beyond displaying the notification and opening the target URL on click.

## Decisions

### 1. Port + Adapter + Factory (`ALERT_PUSH_PORT`) in `modules/alerts/push/`
- **Decision:** Define `ALERT_PUSH_PORT` (`Symbol('ALERT_PUSH_PORT')`) and `AlertPushPort` in `apps/api/src/modules/alerts/push/alert-push.port.ts`, implement `VapidWebPushAdapter` in `apps/api/src/modules/alerts/push/providers/vapid-web-push.adapter.ts`, and wire via `createAlertPushPort(config, vapidAdapter)` in `push.factory.ts` switching on `PUSH_PROVIDER` (default `'VAPID'`) with an exhaustive `never` check.
- **Rationale:** Matches `SEARCH_PORT` (`createSearchPort`) and `AGENTS.md` §3/§5. `VapidWebPushAdapter` is a pure leaf node injecting only `ConfigService<ApiEnv, true>` and normalizing `web-push` HTTP `410`/`404` status codes into a typed `PushDeliveryResult` (`'SENT' | 'EXPIRED_410' | 'FAILED'`) without leaking `web-push` exceptions into `application/`.

### 2. Optional `VAPID_*` Env Vars & Graceful Unconfigured State
- **Decision:** Add `PUSH_PROVIDER` (default `'VAPID'`), `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` as optional strings in `apps/api/src/infra/env.ts` (alongside existing `BREVO_API_KEY` pattern). `VapidWebPushAdapter.isConfigured()` returns `true` only when all three `VAPID_*` values are non-empty.
- **Rationale:** Local dev, CI, and existing E2E tests boot `AppModule` without VAPID keys; `isConfigured()` allows graceful degradation (`SKIPPED` status) when keys are absent.

### 3. `pushSubscription` Ownership in `AlertsModule` + Endpoints under `/v1/me/push-subscriptions`
- **Decision:** Keep `PushSubscription` Mongoose schema and repository inside `apps/api/src/modules/alerts/repositories/` (private to `AlertsModule`), expose push subscription CRUD methods on `AlertsService`, and expose HTTP routes under `/v1/me/push-subscriptions` (either via `MeModule` importing `AlertsModule` or a dedicated controller in `AlertsModule` mounted at `v1/me/push-subscriptions` — keeping `AlertsModule` -> `MeModule` acyclic!).
- **CRITICAL DAG Check:** `AlertsModule` already imports `MeModule` (`AlertsService` reads `MeService.getPreferences`). Therefore `MeModule` MUST NOT import `AlertsModule` (no circular imports / `forwardRef()`). Mounting `PushSubscriptionsController` (`@Controller('v1/me/push-subscriptions')`) inside `AlertsModule` keeps the module DAG strictly acyclic while preserving the `/v1/me/*` REST namespace.

### 4. `apps/web` Service Worker (`public/sw.js`)
- **Decision:** Serve a minimal, static `apps/web/public/sw.js` that handles `push` (parses JSON `{ title, body, url, tag }` and calls `self.registration.showNotification`) and `notificationclick` (focuses an existing window or opens `event.notification.data.url`).
- **Rationale:** Zero build-pipeline complexity, compatible with Next.js 16 App Router and strict CSP headers (`worker-src 'self'`).

### 5. Reuse `@workspace/ui/components/notification-alert` (`<NotificationAlert />`)
- **Decision:** Compose `<NotificationAlert />` from `@workspace/ui/components/notification-alert` for the browser Web Push opt-in / permission status banner in `/settings/notifications` (`NotificationsClient`) and inline permission-denied/unsupported feedback in `/settings/preferences` (`PreferenceForm`), as well as notification inbox items (`badge`, `action` with `Button size="sm"`, `framed`), while keeping `Switch` in `PreferenceForm` and adding a `WEB_PUSH` `Checkbox` in `AlertForm`.
- **Rationale:** Avoids bespoke notification card markup or custom CSS, respects `/shadcn` (`base-nova`) and `AGENTS.md` UI leaf boundaries.

### 6. Strict Architecture & TypeScript Guardrails
- **Decision:**
  - Backend (`apps/api`): Enforce `StandardSchemaValidationPipe`, `AccountRequiredError` for anonymous users, `ObjectId`/`Date` confined to `repositories/*.mapper.ts`, `ALERT_PUSH_PORT` leaf adapter (injecting only `ConfigService<ApiEnv, true>`), and Vitest + Supertest controller/unit tests in `modules/alerts/__tests__/`.
  - Frontend (`apps/web`): Use `API_ROUTES` constants, Zod-parsed `lib/api.ts`, and TanStack Query v5 `queryOptions`/mutations without manual `useQuery<T>`/`useMutation<T>` generics; zero `any`, unsafe `as`, or `space-y-*` utilities.

## Risks / Trade-offs

- **[CSP blocks service worker registration]** → Verify `next.config.ts` CSP includes `worker-src 'self'` (or `default-src 'self'` fallback) so `/sw.js` registers cleanly in production.
- **[Expired browser endpoints accumulate in MongoDB]** → `AlertsService` deletes any `pushSubscription` returning `EXPIRED_410` immediately during `tick` dispatch.
- **[Anonymous users attempting push subscription]** → `PushSubscriptionsController` enforces `AccountRequiredError` (`403`) on write endpoints, matching `MeService` and `AlertsService`.
