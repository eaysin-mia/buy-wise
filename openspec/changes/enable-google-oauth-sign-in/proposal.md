# Proposal

## Why

Google sign-in is unavailable because the API's Better Auth instance does not configure a Google social provider, and the web `AuthProvider` does not expose Google in Better Auth UI's provider list. The existing auth UI already supports social-provider buttons, so this change enables Google sign-in without replacing the current email/password or anonymous-session flows.

## What Changes

- Configure Google OAuth in the existing Better Auth instance using server-only `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` values validated by the API environment schema.
- Expose the configured Google provider through the existing Better Auth UI `AuthProvider` for sign-in and sign-up.
- Prevent partially configured credentials and prevent interactive non-test deployments from presenting a Google button without a working server provider. Tests remain independent of live Google credentials.
- Update the existing README and technical documentation with Google OAuth setup, callback URLs, and required API deployment environment variables without including secrets.
- Preserve email/password authentication, anonymous sessions and account linking, existing session and role behavior, and the existing auth UI. Do not add dependencies or request Google scopes beyond the normal sign-in identity scopes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `api-typed-infra`: validate and use Google OAuth credentials in the existing Better Auth infrastructure.
- `web`: expose Google sign-in and sign-up through the existing Better Auth UI provider configuration.

## Impact

- API auth configuration and environment handling: `apps/api/src/infra/auth/auth.instance.ts`, `apps/api/src/infra/env.ts`, and focused auth/environment tests.
- Existing web auth-provider wiring and auth-flow tests: `apps/web/components/providers.tsx` and relevant tests.
- Existing developer and technical documentation: `.env.example`, `README.md`, `docs/ARCHITECTURE.md`, `docs/API_SPEC.md`, and `docs/ENV_REFERENCE.md`.
- No new package, database schema, API route, authentication provider, or UI system.
- A Google OAuth web client must be created outside the repository. Its client ID and secret must be configured in the API runtime, and its authorized redirect URI must include the deployed auth base URL ending in `/api/auth/callback/google` (plus localhost for local testing). Secrets must not be committed or exposed to the web client.
