# Tasks

## 1. Environment & Dependencies (`apps/api`, `docs/`)

- [x] 1.1 Install `resend` in `apps/api/package.json` (`pnpm --filter api add resend`) and verify installation succeeds.
- [x] 1.2 Add `EMAIL_PROVIDER` (`'RESEND' | 'BREVO'`, default `'RESEND'`), `RESEND_API_KEY`, and `EMAIL_FROM` (default `'BuyWise <noreply@buywise.local>'`) to `apiEnvSchema` and `apiEnvFromConfig()` in `apps/api/src/infra/env.ts`, update `.env.example` and `docs/ENV_REFERENCE.md` (including dedicated subdomain DNS SPF/DKIM/DMARC, `sending_access` key scoping, and `onboarding@resend.dev` test rules), and verify `pnpm --filter api typecheck` passes.

## 2. Shared Infra Email Port & Adapters (`apps/api/src/infra/email/`)

- [x] 2.1 Create `apps/api/src/infra/email/email.port.ts` (`EMAIL_PORT` Symbol, `SendEmailInput` with optional `htmlContent`, `textContent`, and `idempotencyKey`, `SendEmailResult`, `EmailPort`) and `apps/api/src/infra/email/email.factory.ts` (`createEmailPort()` exhaustive `never`-checked switch on `EMAIL_PROVIDER`).
- [x] 2.2 Implement `apps/api/src/infra/email/resend-email.adapter.ts` using the official `resend` SDK (`html` + `text`, `idempotencyKey` forwarding, `{ data, error }` handling, `data.id` logging, bounded retry/backoff on network/`5xx`/`429` respecting `retry-after`, fast-fail on other `4xx`, and `NODE_ENV !== 'production'` console fallback when `RESEND_API_KEY` is unset) and move `brevo-email.adapter.ts` to `apps/api/src/infra/email/brevo-email.adapter.ts` (using `EMAIL_FROM`), adding unit tests in `apps/api/src/infra/email/__tests__/email-adapters.spec.ts` covering retries, non-retryable `4xx`, and idempotency keys, and verifying `pnpm --filter api test` passes.
- [x] 2.3 Export `EMAIL_PORT` from `InfraModule` (`apps/api/src/infra/infra.module.ts`) and update `AlertsModule` + `AlertsService` (`apps/api/src/modules/alerts/`) to inject `EMAIL_PORT` from `InfraModule` and pass a deterministic `idempotencyKey` per alert dispatch (removing duplicate `modules/alerts/email/` adapter files), verifying `alerts.service.spec.ts` and `architecture-boundaries.spec.ts` pass.

## 3. Better Auth Email Templates & Callbacks (`apps/api/src/infra/auth/`)

- [x] 3.1 Create pure `apps/api/src/infra/email/auth-email.templates.ts` generating escaped HTML + plain-text emails for verification, password reset, and email-change confirmation, with unit tests in `apps/api/src/infra/email/__tests__/auth-email.templates.spec.ts` verifying HTML escaping and `url` inclusion.
- [x] 3.2 Wire `EMAIL_PORT` into `createAuthInstance(client, env, emailPort)` in `apps/api/src/infra/auth/auth.instance.ts` and `InfraModule` for `emailVerification.sendVerificationEmail`, `emailAndPassword.sendResetPassword`, and `user.changeEmail.sendChangeEmailConfirmation` (passing per-attempt `idempotencyKey` values), updating `docs/ARCHITECTURE.md` and verifying `pnpm --filter api typecheck && pnpm --filter api test` pass.

## 4. Better Auth UI Configuration (`apps/web`) & Full Verification

- [x] 4.1 Inspect `@better-auth-ui/core` `AuthConfig` types and configure `AuthProvider` in `apps/web/components/providers.tsx` with explicit `emailAndPassword`, `emailVerification`, and `changeEmail` options matching backend Better Auth settings, verifying `pnpm --filter web typecheck && pnpm --filter web lint` pass.
- [x] 4.2 Run full workspace verification (`pnpm typecheck && pnpm lint && pnpm test`) and confirm 0 errors, 0 warnings, and all `architecture-boundaries.spec.ts` checks pass.
