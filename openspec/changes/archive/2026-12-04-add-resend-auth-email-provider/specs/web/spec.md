# Spec Delta

## ADDED Requirements

### Requirement: AuthProvider configures Better Auth UI email flows
`apps/web` `AuthProvider` SHALL explicitly configure `emailAndPassword` (`forgotPassword: true`, `rememberMe: true`), `emailVerification: true`, and `changeEmail: true` to align with the backend Better Auth verification, password reset, and email-change flows.

#### Scenario: User navigates sign-in, verification, and password reset views
- **WHEN** a user signs up, attempts sign-in with an unverified email, requests a password reset, or changes email in `/settings/account`
- **THEN** Better Auth UI renders the matching verification, forgot-password, reset-password, and email-change flows against the same-origin `/api/auth/*` proxy
