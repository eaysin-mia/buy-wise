# web Specification

## Purpose

TBD - created by archiving change phase-5-polish-and-phase-6-hardening. Update Purpose after archive.

## Requirements

### Requirement: Product Detail Watchlist and Alert Actions

The product detail page (`/p/[slug]`) SHALL provide **Save to Watchlist** and **Set Alert** actions for the currently selected variant using `@workspace/ui` `Button` (`size="sm"`), `Dialog`, and `AlertForm`, prompting anonymous users to sign in when `403` is returned.

#### Scenario: User sets a price alert from a product page

- **WHEN** a signed-in user clicks **Set Alert** on `/p/[slug]` and submits `AlertForm`
- **THEN** `POST /v1/me/alerts` is called via `useCreatePriceAlert` with an `Idempotency-Key` header and the dialog closes on success

### Requirement: Alternative, Issue, and Review Theme Components

`apps/web` SHALL provide `<AlternativeCard />`, `<IssueCard />`, and `<ReviewThemeBar />` composed strictly from `@workspace/ui` primitives (`Card`, `Badge`, `Progress`, `EvidenceChip`, `Money`) following `/shadcn` (`base-nova`) composition rules (no custom CSS, no `space-y-*`, no `min-h-*` button overrides, and `nativeButton={false}` on `Link` triggers).

#### Scenario: Low-confidence issue cluster rendering

- **WHEN** `<IssueCard />` renders an issue cluster with `confidence: "LOW"`
- **THEN** it displays `"Isolated reports"` and cites up to 5 evidence chips

### Requirement: Legacy Styling Removal

All `apps/web` pages and components SHALL use `flex`/`gap-*` instead of legacy `space-y-*` / `space-x-*` utilities and compose `@workspace/ui` primitives without custom typography or height overrides.

#### Scenario: Marketing legal pages layout

- **WHEN** rendering `/privacy` and `/terms`
- **THEN** layout stacks use `flex flex-col gap-*` with zero `space-y-*` classes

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

### Requirement: AuthProvider configures Better Auth UI email flows

`apps/web` `AuthProvider` SHALL explicitly configure `emailAndPassword` (`forgotPassword: true`, `rememberMe: true`), `emailVerification: true`, and `changeEmail: true` to align with the backend Better Auth verification, password reset, and email-change flows.

#### Scenario: User navigates sign-in, verification, and password reset views

- **WHEN** a user signs up, attempts sign-in with an unverified email, requests a password reset, or changes email in `/settings/account`
- **THEN** Better Auth UI renders the matching verification, forgot-password, reset-password, and email-change flows against the same-origin `/api/auth/*` proxy

### Requirement: Google is available in the existing auth entry views

The web authentication flow SHALL expose Google sign-in on its existing sign-in and sign-up views using the configured API provider and existing Better Auth UI.

#### Scenario: User chooses Google on sign-in

- **WHEN** an unauthenticated user opens the sign-in view and selects Google
- **THEN** the browser starts the Google OAuth flow through the existing Better Auth API and returns to the configured application destination after success

#### Scenario: User chooses Google on sign-up

- **WHEN** an unauthenticated user opens the sign-up view and selects Google
- **THEN** the browser starts the same Google OAuth flow and a successful first-time authorization creates the user's authenticated session

#### Scenario: Google authorization fails

- **WHEN** Google authorization is cancelled or the OAuth callback fails
- **THEN** the existing auth UI presents the failure without treating the user as signed in

#### Scenario: Google email matches an existing account

- **WHEN** Google returns a verified email already associated with a BuyWise account
- **THEN** Better Auth applies the existing account-linking policy without adding a forced-trust rule for Google
