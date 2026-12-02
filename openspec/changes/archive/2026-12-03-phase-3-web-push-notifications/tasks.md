# Tasks

## 1. Shared DTOs (`packages/dtos`)

- [x] 1.1 Remove Phase 2 `.refine()` blocks rejecting `WEB_PUSH` in `packages/dtos/src/alerts/alerts.dto.ts` and `notifications.webPush: true` in `packages/dtos/src/me/me.dto.ts`, add `PushSubscriptionCreateSchema`, `PushSubscriptionSchema`, `PushSubscriptionListResponseSchema`, and `VapidPublicKeyResponseSchema` (plus `z.infer` types), and verify `pnpm --filter @buywise/dtos build && pnpm --filter @buywise/dtos typecheck` passes.

## 2. Backend Env, Dependency & Push Port/Adapter (`apps/api`)

- [x] 2.1 Add `web-push` (and `@types/web-push` if needed) to `apps/api/package.json` and add optional `PUSH_PROVIDER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` Zod fields to `apps/api/src/infra/env.ts` and `.env.example`; verify `pnpm --filter api typecheck` passes.
- [x] 2.2 Implement `apps/api/src/modules/alerts/push/` (`alert-push.port.ts` with `ALERT_PUSH_PORT`, `providers/vapid-web-push.adapter.ts`, and `push.factory.ts` with exhaustive `never`-checked `switch`), plus unit tests in `apps/api/src/modules/alerts/__tests__/vapid-web-push.adapter.spec.ts` covering unconfigured, `SENT`, `EXPIRED_410`, and `FAILED` outcomes.

## 3. Push Subscription Persistence, Rules & Endpoints (`apps/api`)

- [x] 3.1 Add `PushSubscription` Mongoose schema, mapper, and owner-scoped `PushSubscriptionsRepository` (`{ userId: 1, endpoint: 1 }` unique index) in `apps/api/src/modules/alerts/repositories/`, keeping `ObjectId`/`Date` confined to the repository layer.
- [x] 3.2 Update `intersectNotificationChannels` in `apps/api/src/modules/alerts/domain/alerts.rules.ts` and `AlertsService` (`apps/api/src/modules/alerts/application/alerts.service.ts`) to support `WEB_PUSH` delivery, delete `EXPIRED_410` subscriptions automatically, and manage push subscription CRUD (`getVapidPublicKey`, `listPushSubscriptions`, `upsertPushSubscription`, `deletePushSubscription`); update `alerts.rules.spec.ts` and `alerts.service.spec.ts` and verify tests pass.
- [x] 3.3 Add `PushSubscriptionsController` (`@Controller('v1/me/push-subscriptions')`) in `AlertsModule` enforcing `StandardSchemaValidationPipe` and `AccountRequiredError` for anonymous users, and verify controller/architecture boundary tests pass (`pnpm --filter api test`).

## 4. Web Service Worker & Settings/Alert UI (`apps/web`)

- [x] 4.1 Add `apps/web/public/sw.js` service worker (`push` + `notificationclick` handlers) and verify `worker-src 'self'` compatibility in `apps/web/next.config.ts`.
- [x] 4.2 Add `ME.PUSH_SUBSCRIPTIONS` / `ME.PUSH_SUBSCRIPTIONS_VAPID_KEY` routes to `apps/web/constants/api-routes.ts`, Zod-parsed fetchers in `apps/web/features/alerts/lib/api.ts` (or `features/me/lib/api.ts`), and TanStack Query v5 `queryOptions`/mutation hooks (no manual `useQuery<T>`/`useMutation<T>` generics); verify `pnpm --filter web typecheck` passes.
- [x] 4.3 Compose `<NotificationAlert />` (`@workspace/ui/components/notification-alert`) for the Web Push opt-in / permission status banner and notification inbox in `apps/web/features/alerts/components/notifications-client.tsx`, enable the `Switch` + `<NotificationAlert />` permission feedback in `apps/web/features/me/components/preference-form.tsx`, and add the `WEB_PUSH` `Checkbox` to `apps/web/features/alerts/components/alert-form.tsx` (zero custom CSS or `space-y-*`); verify `pnpm --filter web lint && pnpm --filter web typecheck` passes.

## 5. Full Verification & Roadmap Sync

- [x] 5.1 Run `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm --filter api test:e2e` across the monorepo and check off `WEB_PUSH` in `PLAN.md` once all checks pass.
