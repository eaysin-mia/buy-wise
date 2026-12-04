# Delta for App Shell Navigation

## ADDED Requirements

### Requirement: Desktop sidebar follows recommended BuyWise IA

The app shell MUST render a desktop sidebar with a clear, non-duplicate information architecture.

- The primary `Research` group MUST include `Notifications`, `Search`, and `Compare`.
- The primary `Research` group MUST NOT include `Home` or a duplicate `Research` item.
- The sidebar MUST include a `Recent research` group as the single research section.
- The sidebar MUST include `Library` with `Watchlist`.
- The sidebar MUST include bottom-pinned `Settings` with `Account`, `Security`, and `Preferences`.
- Navigation URLs MUST come from `APP_ROUTES` constants.

#### Scenario: Authenticated user sees recommended desktop IA

- GIVEN an authenticated non-admin user opens the app shell
- WHEN the desktop sidebar renders
- THEN it shows `Notifications`, `Search`, and `Compare` in the primary group
- AND it shows a `Recent research` group with an `All research` entry
- AND it shows `Watchlist` in `Library`
- AND it shows `Account`, `Security`, and `Preferences` in bottom `Settings`
- AND it does not show `Home` or a duplicate top-level `Research` item

### Requirement: Recent research uses shadcn sidebar patterns

The Recent research group MUST follow `@workspace/ui` sidebar patterns and provide a stable research entry point.

- The group MUST include a `SidebarGroupAction` for “New research” linking to `APP_ROUTES.RESEARCH`.
- The group MUST include `All research` linking to `APP_ROUTES.RESEARCH`.
- Dynamic session items MUST link to `APP_ROUTES.RESEARCH_SESSION(id)`.
- When there are no sessions, the group MUST show a `Start new research` action and MUST NOT show `View all`.
- In icon-collapsed desktop mode, `All research` MUST remain accessible; dynamic session rows MAY be hidden.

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

## MODIFIED Requirements

### Requirement: Navigation active state

Navigation active state MUST be computed consistently by path matching.

- `matchesNavUrl` MUST be used for top-level and nested items.
- `/research/[id]` MUST mark the corresponding recent session active.

## REMOVED Requirements

### Requirement: Home in authenticated app shell nav

The authenticated app shell navigation MUST NOT include a Home item.

#### Scenario: Home removed

- GIVEN the app shell renders
- WHEN navigation items are displayed
- THEN no Home nav item is shown in desktop sidebar or mobile dock
