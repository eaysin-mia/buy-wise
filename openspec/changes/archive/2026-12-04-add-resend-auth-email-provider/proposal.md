# Proposal

## Why

BuyWise currently only supports Brevo for price alert emails (`BrevoEmailAdapter` in `modules/alerts`), while Better Auth's production `sendVerificationEmail`, `sendResetPassword`, and `changeEmail` callbacks only log warnings and are not wired to any mail provider. Adding a Resend email provider (`resend` SDK) via a shared `InfraModule` `EmailPort` + factory and wiring Better Auth + Better Auth UI email flows end-to-end enables reliable production transactional auth and alert emails.

## What Changes

- Add `EMAIL_PROVIDER` (`'RESEND' | 'BREVO'`, default `'RESEND'`), `RESEND_API_KEY`, and `EMAIL_FROM` to `apiEnvSchema` in `apps/api/src/infra/env.ts`, `.env.example`, and `docs/ENV_REFERENCE.md`.
- Introduce a leaf `EmailPort` (`EMAIL_PORT` Symbol token), `ResendEmailAdapter` (using the official `resend` SDK with `html` + `text` payloads and `error` handling), `BrevoEmailAdapter`, and `createEmailPort()` factory inside `apps/api/src/infra/email/`, exported by `InfraModule`.
- Refactor `AlertsModule` to inject `EMAIL_PORT` from `InfraModule` (eliminating duplicate provider wiring while preserving `ALERT_EMAIL_PORT` semantics cleanly).
- Wire Better Auth (`apps/api/src/infra/auth/auth.instance.ts`) `emailVerification.sendVerificationEmail`, `emailAndPassword.sendResetPassword`, and `user.changeEmail.sendChangeEmailConfirmation` to `EmailPort` with HTML + plain-text auth email templates (`apps/api/src/infra/email/auth-email.templates.ts`) and dev-console fallback when no API key is set.
- Configure Better Auth UI (`apps/web/components/providers.tsx` `AuthProvider`) for `emailAndPassword` (`forgotPassword`, `rememberMe`), `emailVerification`, and `changeEmail` flows matching Better Auth's server configuration.

## Capabilities

### New Capabilities

_(none)_

### Modified Capabilities

- `api-typed-infra`: Add `EMAIL_PROVIDER`, `RESEND_API_KEY`, and `EMAIL_FROM` to Zod env validation; provide `EMAIL_PORT` via `InfraModule` (`ResendEmailAdapter` and `BrevoEmailAdapter`) and wire Better Auth verification, password reset, and email-change confirmation emails.
- `web`: Explicitly configure `AuthProvider` (`@better-auth-ui/react`) with email verification, password reset, and email change options aligned with Better Auth's server setup.

## Impact

- `apps/api`: `package.json` (`resend` dependency), `src/infra/env.ts`, `src/infra/infra.module.ts`, `src/infra/email/*`, `src/infra/auth/auth.instance.ts`, `src/modules/alerts/alerts.module.ts`, `src/modules/alerts/application/alerts.service.ts`.
- `apps/web`: `components/providers.tsx` (`AuthProvider` props).
- Docs & Config: `.env.example`, `docs/ENV_REFERENCE.md`, `docs/ARCHITECTURE.md`.
