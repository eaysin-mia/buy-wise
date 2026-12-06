## ADDED Requirements

### Requirement: Preference-aware slot filling in research follow-up messages

When a follow-up message requests an action, the research service SHALL resolve catalog entities (`productId`, `variantId`) from verified session or catalog records, inspect the user's `userPreference` (when registered), and attach an `actionProposal` on the persisted assistant `researchMessage` in `NEEDS_INPUT` status (with `clarifications` and `missingFields`) when required parameters or preferences are missing or disabled, or `READY_TO_CONFIRM` status when complete.

#### Scenario: Missing target price or disabled notification channel triggers NEEDS_INPUT

- **WHEN** a registered user with `notifications.email = false` asks `"Notify me by email when Galaxy A55 drops in price"` without specifying a target price or percent drop
- **THEN** the assistant reply includes `actionProposal.status = "NEEDS_INPUT"`, `missingFields` listing the alert threshold and email notification preference, and `clarifications` asking for both

#### Scenario: Complete parameters with satisfied preferences produce READY_TO_CONFIRM

- **WHEN** a registered user with `notifications.inApp = true` asks `"Set an in-app alert for Galaxy A55 below 38000 BDT"` and the product resolves to a verified `variantId`
- **THEN** the assistant reply includes `actionProposal.status = "READY_TO_CONFIRM"` with the resolved `variantId`, `targetPriceMinor: 3800000`, `channels: ["IN_APP"]`, and `requiresAccount: true`

#### Scenario: Missing baseline price for PERCENT_DROP asks for TARGET_PRICE instead

- **WHEN** a user requests a percentage-drop alert for a product variant that has no active `currentLowest` baseline price
- **THEN** the assistant reply returns `actionProposal.status = "NEEDS_INPUT"` asking for a `TARGET_PRICE` threshold rather than proposing an invalid `PERCENT_DROP` alert

#### Scenario: Ambiguous product reference triggers a single-select clarification

- **WHEN** a user requests an action without naming a unique product and multiple session or catalog products match
- **THEN** the assistant reply returns `actionProposal.status = "NEEDS_INPUT"` with a `SINGLE_SELECT` clarification listing the candidate products instead of guessing

### Requirement: Human-in-the-loop action confirmation with preference-first execution

`POST /v1/research/:id/actions/confirm` (`@Session()`, owner-only, rate-limited, requiring `Idempotency-Key`) SHALL atomically transition `actionProposal.status` (`READY_TO_CONFIRM` to `EXECUTING` to `EXECUTED`), enforce registered `ACCOUNT` auth for user-state actions, re-validate overrides and `SafeFetcher` URLs server-side, persist any `preferencePatch` first, and execute the deterministic backend service.

#### Scenario: Preference update is saved before executing the requested action

- **WHEN** a registered user confirms an `actionProposal` that includes both `preferencePatch: { notifications: { email: true, inApp: true, webPush: false } }` and `CREATE_PRICE_ALERT`
- **THEN** the API persists the updated `userPreference` first, creates the `priceAlert`, marks `actionProposal.status = "EXECUTED"`, and returns `200 OK`

#### Scenario: Concurrent or duplicate confirmation never executes twice

- **WHEN** two concurrent `POST /v1/research/:id/actions/confirm` requests arrive with different `Idempotency-Key` headers for the same `actionId`
- **THEN** only the first request transitions `READY_TO_CONFIRM` to `EXECUTING` and runs the action, while the second returns `409 Conflict` (and matching `Idempotency-Key` retries within 24h replay the `EXECUTED` response)

#### Scenario: Anonymous guest confirming an account-only action is rejected with 403

- **WHEN** an anonymous guest calls `POST /v1/research/:id/actions/confirm` for `CREATE_PRICE_ALERT`, `SAVE_PRODUCT`, or `SET_USER_PREFERENCE`
- **THEN** the API responds with `403 Forbidden` without mutating preferences, alerts, or saved products

#### Scenario: Cancelling a pending action marks it CANCELLED without side effects

- **WHEN** the session owner calls `POST /v1/research/:id/actions/cancel` with `{ messageId, actionId }`
- **THEN** the API transitions `actionProposal.status` to `"CANCELLED"` without executing any write service and returns `200 OK`
