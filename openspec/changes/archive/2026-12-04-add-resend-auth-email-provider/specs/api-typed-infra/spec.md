# Spec Delta

## ADDED Requirements

### Requirement: Email provider configuration validated through Zod
`apiEnvSchema` SHALL validate `EMAIL_PROVIDER` (`'RESEND' | 'BREVO'`, default `'RESEND'`), `RESEND_API_KEY`, `BREVO_API_KEY`, and `EMAIL_FROM` (default `'BuyWise <noreply@buywise.local>'`).

#### Scenario: Production configuration selects Resend with verified sender
- **WHEN** `EMAIL_PROVIDER=RESEND`, `RESEND_API_KEY`, and `EMAIL_FROM` are configured
- **THEN** `InfraModule` binds the Resend email adapter as `EMAIL_PORT` using `EMAIL_FROM` as the default sender

### Requirement: Shared InfraModule EmailPort supports Resend and Brevo adapters
`InfraModule` SHALL export `EMAIL_PORT` wired via an exhaustive factory over `EMAIL_PROVIDER`, supporting `ResendEmailAdapter` (multi-part `html` and `text`, optional `idempotencyKey`, and retry with backoff on network/`5xx`/`429` without retrying other `4xx` errors) and `BrevoEmailAdapter`, with console fallback in non-production environments when no API key is set.

#### Scenario: Alert service and auth share InfraModule email transport
- **WHEN** `AlertsModule` or Better Auth dispatches an email with an optional `idempotencyKey`
- **THEN** both resolve `EMAIL_PORT` from `InfraModule`, log the provider email ID on success, and retry transient `429`/`5xx`/network errors without duplicating provider adapters

### Requirement: Better Auth dispatches verification, password reset, and email-change emails
`createAuthInstance` SHALL wire `emailVerification.sendVerificationEmail`, `emailAndPassword.sendResetPassword`, and `user.changeEmail.sendChangeEmailConfirmation` to `EmailPort` using escaped HTML and plain-text templates.

#### Scenario: User signs up or requests password reset in production
- **WHEN** Better Auth triggers `sendVerificationEmail`, `sendResetPassword`, or `sendChangeEmailConfirmation`
- **THEN** `EmailPort.send()` dispatches an email containing both HTML and plain-text action links without blocking on provider failures
