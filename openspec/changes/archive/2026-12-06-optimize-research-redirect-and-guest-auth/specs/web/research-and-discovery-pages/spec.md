# Spec Delta

## ADDED Requirements

### Requirement: Landing page transitions promptly to research workspace and gates second guest prompt with sign-in

`HomeResearchHero` and `ResearchHistoryClient` SHALL prefetch `/research`, reuse already-loaded client session state before calling `getSession()`, redirect immediately to `/research/[id]` upon receiving `202 { id }`, and gate a 2nd anonymous guest prompt with a sign-in/sign-up card while preserving the unsent draft across `/auth/*` and defaulting post-login `redirectTo` to `/research`.

#### Scenario: Anonymous guest attempting a second prompt sees sign-in upgrade prompt with draft preservation

- **WHEN** an anonymous guest who has already used their 1 free research prompt submits a 2nd prompt on `/` or `/research`
- **THEN** the UI saves the unsent draft in `sessionStorage`, presents sign-in/sign-up actions linking to `/auth/sign-in?redirectTo=...` and `/auth/sign-up?redirectTo=...`, and restores the draft in `ResearchComposer` after authentication

#### Scenario: Auth pages inform anonymous guests that their previous research will be saved

- **WHEN** an anonymous guest opens `/auth/sign-in` or `/auth/sign-up`
- **THEN** the page displays a clear notice that their previous research session will be saved to their account and redirects to `redirectTo` (or `/research` by default) upon completion
