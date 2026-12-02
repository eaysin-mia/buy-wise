# Spec Delta

## ADDED Requirements

### Requirement: Phase 3 Web Push DTO contracts and channel enablement
`@buywise/dtos/alerts` and `@buywise/dtos/me` SHALL accept `WEB_PUSH` in alert channel schemas (`CreatePriceAlertSchema`, `UpdatePriceAlertSchema`) and `notifications.webPush: true` in `UpsertUserPreferenceSchema`, and SHALL export `PushSubscriptionCreateSchema`, `PushSubscriptionSchema`, `PushSubscriptionListResponseSchema`, and `VapidPublicKeyResponseSchema` along with their `z.infer` types.

#### Scenario: Creating an alert with WEB_PUSH channel validates cleanly
- **WHEN** a client submits `channels: ["IN_APP", "WEB_PUSH"]` to `CreatePriceAlertSchema`
- **THEN** Zod validation succeeds without Phase 2 rejection

#### Scenario: Updating user preferences with webPush enabled validates cleanly
- **WHEN** a client submits `notifications: { email: true, webPush: true, inApp: true }` to `UpsertUserPreferenceSchema`
- **THEN** Zod validation succeeds without Phase 2 rejection
