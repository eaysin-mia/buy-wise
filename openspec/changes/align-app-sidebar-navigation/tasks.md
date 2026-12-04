# Tasks

## 1. Navigation config and role-aware IA

- [x] 1.1 Update `apps/web/constants/navigation.ts` to define static app-shell IA (Research: Home/Search/Research/Compare; Library: Watchlist; Admin role-gated Users; Settings bottom: Account/Security/Preferences/Notifications) using `APP_ROUTES`, with explicit mobile dock metadata/order. Verify by unit coverage that `getAppNavigationItems()` and dock helper return expected items/active states for nested settings/admin/research routes and that dock selection does not depend on child presence.
- [x] 1.2 Update `apps/web/app/(app)/layout.tsx` to pass the same `isAdmin` signal to `MobileBottomNav` as `AppSidebar`; verify non-admin mobile receives no admin nav items.

## 2. UI primitives and app-shell rendering

- [x] 2.1 Extend `packages/ui/src/components/app-layout/nav-main.tsx` (and `nav-secondary.tsx` if needed) with optional backward-compatible `label` prop(s) so BuyWise can render Research/Library/Admin/Settings group labels without hardcoding "Platform". Verify existing consumers still render with default labels.
- [x] 2.2 Add `apps/web/components/layout/nav-recent-research.tsx` using `@workspace/ui` sidebar primitives and existing `useResearchHistory` query (capped limit, e.g. 8). Render recent session links to `APP_ROUTES.RESEARCH_SESSION(id)`, a "All research" link to `APP_ROUTES.RESEARCH`, and non-blocking loading/empty/error states. Verify active state on `/research/[id]`.
- [x] 2.3 Update `apps/web/components/layout/app-sidebar.tsx` to render Research, Recent Research, Library, role-gated Admin, and bottom-pinned Settings using `@workspace/ui` sidebar primitives; do not reuse `NavProjects` for sessions. Verify desktop layout matches the spec.
- [x] 2.4 Update `apps/web/components/layout/mobile-bottom-nav.tsx` to use explicit dock metadata/order, accept `isAdmin`, and show Recent Research/Library/Settings/Admin sections in More drawer with active states. Verify mobile dock and drawer behavior for admin and non-admin users.

## 3. Verification and docs alignment

- [x] 3.1 Add or update web tests for navigation config/rendering (nested active routes, admin gating, mobile dock/drawer behavior, recent research loading/empty/populated states, Watchlist not under Settings) and verify targeted `pnpm --filter web test` passes.
- [x] 3.2 Run `pnpm --filter web typecheck` and `pnpm --filter web lint` after implementation and verify both pass with zero errors.

## Workflow follow-up

- After implementation, run `openspec status --change "align-app-sidebar-navigation"` and start the apply/archive workflow only when explicitly requested.
