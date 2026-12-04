# Design

## Context

`apps/api` currently isolates `BrevoEmailAdapter` inside `modules/alerts/email/`, while `apps/api/src/infra/auth/auth.instance.ts` logs warnings in production for `sendResetPassword` and `sendVerificationEmail` and omits `user.changeEmail`. Because `AGENTS.md` forbids `infra/` from importing `modules/*`, the shared email transport must live in `infra/` and be exported to both `createAuthInstance` and `AlertsModule`. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**
- Provide a single leaf `EmailPort` (`EMAIL_PORT` Symbol) + `createEmailPort()` factory in `apps/api/src/infra/email/` supporting `ResendEmailAdapter` (official `resend` SDK) and `BrevoEmailAdapter`.
- Send both `html` and `text` parts in transactional emails per Resend deliverability best practices.
- Wire Better Auth `sendVerificationEmail`, `sendResetPassword`, and `sendChangeEmailConfirmation` in `auth.instance.ts` with clean escaped HTML/text templates and non-blocking dispatch (`void` + structured error logging) to avoid timing/latency leaks.
- Align `apps/web/components/providers.tsx` (`AuthProvider`) with Better Auth UI's `emailAndPassword`, `emailVerification`, and `changeEmail` options.

**Non-Goals:**
- Adding `react-email` rendering runtime to `apps/api` (keep `apps/api` free of React runtime dependencies; use pure TypeScript escaped HTML + plain-text builders in `infra/email/auth-email.templates.ts`).
- Adding Email OTP or Magic Link plugins (stick to Better Auth link-based verification/reset/change-email flows already mounted in `apps/web/app/(auth)/auth/[path]/page.tsx`).

## Decisions

1. **Place `EmailPort`, adapters, and factory in `apps/api/src/infra/email/`:**
   - *Rationale:* `InfraModule` is the leaf dependency imported by all feature modules (`AlertsModule` already imports `InfraModule`) and owns `AUTH_INSTANCE`. Placing `EMAIL_PORT` in `infra/email/` preserves the acyclic DAG (`infra/` never imports `modules/*`) and eliminates duplicate provider code.
   - *Alternative considered:* Creating an `EmailModule` in `modules/email/`. Rejected because `InfraModule` cannot import `modules/*`.

2. **Use the official `resend` SDK in `ResendEmailAdapter`:**
   - *Rationale:* Follows Resend's recommended Node.js pattern (`new Resend(apiKey)` + `resend.emails.send({ from, to, subject, html, text }, { idempotencyKey })`), checking `{ data, error }` explicitly, logging `data.id` on success, and normalizing failures into `{ sent: false, error }` without throwing unhandled rejections.
   - *Idempotency & Retries:* `SendEmailInput` accepts an optional `idempotencyKey?: string` (used for auth links and alert notifications). `ResendEmailAdapter` retries transient errors (network failures, `5xx`, and `429` respecting `Retry-After`) with bounded exponential backoff, and fails fast on non-`429` `4xx` errors (`400`, `401`, `403`, `422`).
   - *Note:* `EmailPort.send()` accepts optional `htmlContent` alongside `textContent` so auth emails send multi-part HTML + text while alert emails continue working seamlessly.

3. **Non-blocking `void` dispatch in Better Auth email callbacks:**
   - *Rationale:* Better Auth best practices recommend not blocking auth HTTP responses on third-party SMTP/API latency (which also avoids user-enumeration timing side channels). Callbacks invoke `void emailPort.send(...)` and log a structured warning if `sent === false` or an unexpected error occurs.

4. **Dev/test console fallback:**
   - *Rationale:* When `NODE_ENV !== 'production'` and the selected provider's API key (`RESEND_API_KEY` or `BREVO_API_KEY`) is absent, the adapter logs `[DEV EMAIL]` and returns `{ sent: true, providerMessageId: 'dev-console' }`. In `production`, a missing API key logs an error and returns `{ sent: false, error: '...' }` instead of silently pretending to send.

## Risks / Trade-offs

- **Unverified sender domain on Resend (`403` error):** Resend rejects sending to external recipients using `onboarding@resend.dev` or unverified domains → Mitigated by adding `EMAIL_FROM` to `apiEnvSchema` and documenting dedicated subdomain setup (e.g., `mail.yourdomain.com` with SPF, DKIM, and DMARC), `sending_access` API key scoping, and `onboarding@resend.dev` pre-verification test rules in `docs/ENV_REFERENCE.md`.
- **`@better-auth-ui/react` prop shape mismatch:** `AuthProviderProps` in `@better-auth-ui/react` must match the installed `^1.7.34` types → Mitigated by checking the exact `AuthConfig` interface in `node_modules/@better-auth-ui/core` during apply and verifying with `pnpm --filter web typecheck`.
