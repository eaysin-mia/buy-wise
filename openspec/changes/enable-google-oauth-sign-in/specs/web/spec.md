# Spec Delta

## ADDED Requirements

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
