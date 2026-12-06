# web/app-shell-navigation Specification

## Purpose

Defines the authenticated BuyWise app-shell desktop sidebar, recent research group, mobile bottom dock, and role-gated navigation rules.

## Requirements

### Requirement: Desktop sidebar follows recommended BuyWise IA

The app shell MUST render a desktop sidebar with `Inbox`, `Search`, and `Compare` in the primary group (no `Home` or duplicate `All research`), a `Recent research` group with `New research` first followed by recent sessions, `Library` (`Watchlist`), and bottom-pinned `Settings` (`Account`, `Security`, `Preferences`) using `APP_ROUTES` constants.

#### Scenario: Authenticated user sees recommended desktop IA

- GIVEN an authenticated non-admin user opens the app shell
- WHEN the desktop sidebar renders
- THEN it shows `Inbox`, `Search`, and `Compare` in the primary group
- AND it shows a `Recent research` group with `New research` first followed by recent sessions
- AND it shows `Watchlist` in `Library`
- AND it shows `Account`, `Security`, and `Preferences` in bottom `Settings`
- AND it does not show `Home` or a duplicate `All research` item

### Requirement: Recent research uses shadcn sidebar patterns

The Recent research group MUST follow `@workspace/ui` sidebar patterns, rendering `New research` (`APP_ROUTES.RESEARCH`) as its first item followed by recent session items (`APP_ROUTES.RESEARCH_SESSION(id)`) or a muted `No recent research` label when empty.

#### Scenario: Empty recent research state

- GIVEN the research history query returns no sessions
- WHEN the Recent research group renders
- THEN it shows `New research` first followed by a muted `No recent research` item
- AND does not show `All research`

#### Scenario: Recent research session is active

- GIVEN the user is on `/research/:id`
- WHEN the sidebar renders
- THEN the matching recent session item is active
- AND the More/drawer context treats research sessions as active where applicable

### Requirement: Mobile dock uses explicit metadata

The mobile bottom dock MUST be driven by explicit navigation metadata, not by whether an item has children.

- The dock MUST show `Search`, `Compare`, `Watchlist`, and `Notifications` in configured order.
- The More drawer MUST expose `Recent research`, `Library`, role-gated `Admin`, and `Settings`.
- The More drawer MUST receive `isAdmin` from the app layout.

#### Scenario: Mobile dock order is stable

- GIVEN mobile navigation renders
- WHEN dock items are resolved
- THEN they appear in the explicit configured order
- AND adding children to nav items does not remove dock entries implicitly

### Requirement: Admin navigation is role-gated

Admin navigation MUST only render for users with admin role.

#### Scenario: Non-admin user

- GIVEN `isAdmin` is false
- WHEN desktop sidebar and mobile More drawer render
- THEN Admin items are not present

#### Scenario: Admin user

- GIVEN `isAdmin` is true
- WHEN desktop sidebar and mobile More drawer render
- THEN Admin items are present and active on `/admin/users`

### Requirement: Navigation active state

Navigation active state MUST be computed consistently by path matching (`matchesNavUrl` for top-level and nested items, and `/research/[id]` marking the corresponding recent session active).

#### Scenario: Active route highlights matching navigation item

- GIVEN the user navigates to a nested settings route or `/research/:id`
- WHEN the sidebar renders
- THEN `matchesNavUrl` marks the matching item active and `/research/:id` highlights the corresponding recent session
