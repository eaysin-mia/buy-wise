# Design

## Context

See proposal.md for the motivation. The API mounts Better Auth at `/api/auth/*`, uses a MongoDB adapter, and already encrypts stored OAuth tokens. `apps/web/components/providers.tsx` wraps the existing `@better-auth-ui/react` provider but currently omits its `socialProviders` option. Better Auth UI 1.7.34 supports explicitly listing built-in providers; Better Auth 1.7.29 requires a Google client ID and secret in the server configuration.

## Goals / Non-Goals

**Goals:**

- Add Google identity sign-in through the existing API, UI, and session flow.
- Ensure the sign-in option cannot be exposed in an interactive runtime whose API has no complete Google provider configuration.
- Keep tests deterministic and independent of Google network access or real credentials.
- Keep credentials server-side and retain the current email/password, anonymous-session, email-verification, and account-linking behavior.

**Non-Goals:**

- Add another identity provider, OAuth library, auth route, database collection, or UI dependency.
- Add Google API access or request scopes beyond standard identity sign-in.
- Change account-linking policy, roles, guest-account migration, or the existing authentication UI layout.

## Decisions

1. **Configure Google in the existing API auth factory.** Read `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` from the validated API environment and pass them to Better Auth's built-in Google provider. Keep Better Auth's existing `baseURL`, MongoDB adapter, cookie/session settings, and `encryptOAuthTokens` configuration. No new auth handler or provider abstraction is needed.

2. **Require a complete credential pair outside tests.** Validate both values together and reject missing or partial values before serving interactive non-test environments. Tests may omit both and must not contact Google. This is preferable to silently skipping provider configuration while the UI advertises a button that cannot work.

3. **Declare the provider in the existing Better Auth UI context.** Set the provider list to Google in the existing web `AuthProvider`. Its current sign-in and sign-up forms already render social-provider buttons and use Better Auth's social sign-in flow; the auth client does not need a provider plugin.

4. **Require verified identity for automatic account linking.** Do not add Google to a forced-trust list. Require both the existing BuyWise account and Google to report the same email as verified before automatically linking them. Users who cannot meet that check should sign in with their original method and explicitly link Google from account settings. Keep the current token encryption and default identity scopes.

5. **Treat OAuth credentials and callback registration as deployment setup.** Add variable names and setup instructions, not credential values. Register exact callback URIs derived from the auth base URL, including local development and production. Google requires exact redirect URI matches; preview sign-in is supported only on a stable preview origin registered with Google and used as the browser origin. Arbitrary per-deployment preview URLs are not promised to work.

6. **Verify without a live provider.** Add focused tests for environment pairing/requiredness, provider configuration, and web provider exposure/error handling. Keep any real Google OAuth round trip as a manual opt-in smoke test after credentials and callback URLs are configured.

## Risks / Trade-offs

- [A deployment without Google OAuth credentials cannot start outside tests] → Document the required server environment variables and configure them in every interactive deployment before rollout.
- [Unregistered or mismatched callback URLs fail at Google] → Document the exact callback path, require `BETTER_AUTH_URL` to match the browser origin, and use a registered stable preview origin when preview OAuth is needed.
- [New Google-only accounts cannot authenticate if the provider is later removed] → Roll back provider code and configuration together, but do not delete Better Auth account records; restore the provider to recover OAuth access.
- [Verified-email account linking can affect which existing user receives a Google login] → Require both local and Google email verification for implicit linking, never force-trust the provider, and constrain linking to matching email addresses.

## Migration Plan

1. Create a Google OAuth web client and register the exact local, production, and any stable preview callback URIs.
2. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as server-side API environment variables for each interactive environment. Keep them out of web-public variables and source control.
3. Deploy the API and web changes together, then verify the provider button, Google authorization, callback, and resulting session on each registered origin. Existing email/password and anonymous flows remain available.
4. If rollback is required, restore the prior API/web release and remove the Google variables only after rollback. Retain existing Better Auth account records.

## Open Questions

None. Google OAuth client creation and environment configuration are external deployment prerequisites; no credential values are needed in this change.
