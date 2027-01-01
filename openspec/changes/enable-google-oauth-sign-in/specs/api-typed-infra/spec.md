# Spec Delta

## ADDED Requirements

### Requirement: Google OAuth is configured with complete server-side credentials
The API SHALL configure Google as a Better Auth social provider using server-only client credentials. Every non-test environment SHALL reject missing or partial Google credentials before serving authentication requests; test runs SHALL remain independent of live Google credentials.

#### Scenario: Interactive API starts with complete Google credentials
- **WHEN** a non-test API environment provides both Google OAuth client credentials
- **THEN** Better Auth enables Google sign-in and derives its callback from the configured authentication base URL

#### Scenario: Interactive API starts without Google credentials
- **WHEN** a non-test API environment omits both Google OAuth client credentials
- **THEN** environment validation fails before the API serves requests, preventing an unusable Google sign-in option

#### Scenario: API receives only one Google credential
- **WHEN** an API environment provides only the client ID or only the client secret
- **THEN** environment validation fails without logging or exposing the provided credential

#### Scenario: Tests run without live Google credentials
- **WHEN** the API starts in the test environment without Google OAuth credentials
- **THEN** tests can construct the existing auth configuration without making requests to Google

### Requirement: Google sign-in requests only identity information
Google authentication SHALL use the provider's standard sign-in identity scopes and SHALL NOT request unrelated Google APIs or additional user permissions.

#### Scenario: User authorizes BuyWise sign-in
- **WHEN** a user completes the standard Google OAuth sign-in flow
- **THEN** the flow requests only the identity information needed to authenticate the user
