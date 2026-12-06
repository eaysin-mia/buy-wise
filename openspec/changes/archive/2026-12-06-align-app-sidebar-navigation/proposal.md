# Proposal: Align App Sidebar and Mobile Navigation With Current IA

## Intent

The app shell navigation has drifted from BuyWise’s current direction. The proposal is to make desktop and mobile navigation follow a clear, shadcn-recommended sidebar IA: remove the duplicate top-level Research item, keep Recent Research as the single research section with an always-available “New research” action, replace Home with Notifications in the primary group, and keep mobile dock metadata explicit.

## Scope

### In scope

- Update desktop sidebar IA in `apps/web/components/layout/app-sidebar.tsx`.
- Update mobile bottom nav and More drawer in `apps/web/components/layout/mobile-bottom-nav.tsx`.
- Update navigation config/helpers in `apps/web/constants/navigation.ts`.
- Add app-layer `NavRecentResearch` in `apps/web/components/layout/nav-recent-research.tsx` using `@workspace/ui` sidebar primitives (`SidebarGroupAction`, menu buttons, tooltips).
- Keep `packages/ui` presentational; only backward-compatible label prop additions already used.

### Out of scope

- New backend endpoints, DTOs, or DB schema changes.
- Notification unread counts/badges (future enhancement).
- Removing `/` route; only sidebar/mobile nav entry is removed.

## Approach

- **Primary nav (Research group):** `Notifications`, `Search`, `Compare` (no Home, no duplicate Research).
- **Recent Research group:** `SidebarGroupAction` (+) for “New research” linking to `/research`; first menu item `All research` linking to `/research`; dynamic recent session items linking to `/research/[id]`; empty state shows “Start new research” CTA; loading/error states are non-blocking. Dynamic session items are hidden in icon-collapsed mode; “All research” remains visible.
- **Library:** `Watchlist`.
- **Admin:** role-gated `Users`.
- **Settings (bottom):** `Account`, `Security`, `Preferences` (Notifications removed to avoid duplicate).
- **Mobile dock:** explicit metadata/order - `Search`, `Compare`, `Watchlist`, `Notifications`. No derivation from missing children.
- **Active state:** `matchesNavUrl` for all items, including `/research/[id]`; More drawer active for settings/admin/recent research sessions.

## Affected Areas

| Area | Impact | Description |
|------|--------|-------------|
| `apps/web/constants/navigation.ts` | Modified | Static IA, dock metadata, helpers |
| `apps/web/components/layout/app-sidebar.tsx` | Modified | Desktop composition |
| `apps/web/components/layout/mobile-bottom-nav.tsx` | Modified | Explicit dock + role-gated drawer |
| `apps/web/components/layout/nav-recent-research.tsx` | New | Recent research using shadcn sidebar primitives |
| `apps/web/features/__tests__/navigation.test.ts` | New | Navigation helper coverage |
| `openspec/changes/align-app-sidebar-navigation/*` | Modified | Planning artifacts kept coherent |

## Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| Icon-collapsed mode loses research entry | Med | Keep `All research` visible; hide only dynamic session rows |
| Duplicate active states for Notifications/Search/Compare | Low | Single source config + tests |
| OpenSpec artifacts drift from implementation | Med | Update proposal/spec/design/tasks with implementation |

## Rollback Plan

Revert the web/ui navigation commits; no data or API migrations involved.

## Dependencies

- Existing `useResearchHistory` query and `APP_ROUTES`.
- Existing `@workspace/ui` sidebar primitives including `SidebarGroupAction`.

## Success Criteria

- [ ] Desktop sidebar shows no Home and no duplicate top-level Research; Recent Research is single research section with + action and All research.
- [ ] Mobile dock uses explicit metadata and includes Notifications instead of Home.
- [ ] Role-gated Admin remains hidden for non-admin users.
- [ ] `pnpm --filter web typecheck`, `pnpm --filter web lint`, and navigation tests pass.
