# web/app-shell-navigation Specification

## Purpose

Defines the authenticated BuyWise app-shell desktop sidebar, recent research group, mobile bottom dock, and role-gated navigation rules.

## Requirements

### Requirement: Desktop sidebar follows recommended BuyWise IA

The app shell MUST render a desktop sidebar with `Notifications`, `Search`, and `Compare` in the primary group (no `Home` or duplicate `Research`), a `Recent research` group, `Library` (`Watchlist`), and bottom-pinned `Settings` (`Account`, `Security`, `Preferences`) using `APP_ROUTES` constants.

#### Scenario: Authenticated user sees recommended desktop IA

- GIVEN an authenticated non-admin user opens the app shell
- WHEN the desktop sidebar renders
- THEN it shows `Notifications`, `Search`, and `Compare` in the primary group
- AND it shows a `Recent research` group with an `All research` entry
- AND it shows `Watchlist` in `Library`
- AND it shows `Account`, `Security`, and `Preferences` in bottom `Settings`
- AND it does not show `Home` or a duplicate top-level `Research` item

### Requirement: Recent research uses shadcn sidebar patterns

The Recent research group MUST follow `@workspace/ui` sidebar patterns with a `SidebarGroupAction` for “New research” (`APP_ROUTES.RESEARCH`), `All research` (`APP_ROUTES.RESEARCH`), dynamic session items (`APP_ROUTES.RESEARCH_SESSION(id)`), and `Start new research` when empty (no `View all`), keeping `All research` accessible in icon-collapsed mode.

#### Scenario: Empty recent research state

- GIVEN the research history query returns no sessions
- WHEN the Recent research group renders
- THEN it shows `All research`
- AND it shows `Start new research`
- AND it does not show `View all`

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
