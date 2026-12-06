# Design: Align App Sidebar and Mobile Navigation

## Technical Approach

Refactor web navigation config into an explicit IA model, add an app-layer `NavRecentResearch` component using `@workspace/ui` sidebar primitives, and wire desktop/mobile shells to the same active-state helpers. Keep `packages/ui` presentational.

## Architecture Decisions

### Decision: Explicit nav config groups

| Option | Pros | Cons | Choice |
|--------|------|------|--------|
| Single `navMain` with ad-hoc filtering | small diff | hard to reason about IA | No |
| Explicit `navMain/library/admin/settings/mobileDock` config | clear IA, testable, stable mobile dock | slightly larger config type | **Yes** |

### Decision: Recent Research as single research section

| Option | Pros | Cons | Choice |
|--------|------|------|--------|
| Keep top-level Research and Recent Research | redundant access | confusing duplicate | No |
| Remove top-level Research; Recent Research has `All research` + `+` action + sessions | single research destination, shadcn pattern | icon-collapsed needs care | **Yes** |

### Decision: Icon-collapsed behavior

- `All research` remains visible as a normal `SidebarMenuButton` with tooltip.
- Dynamic session rows and empty/loading/error text rows are hidden with `group-data-[collapsible=icon]:hidden`.
- `SidebarGroupAction` is hidden in icon-collapsed mode by the UI primitive; `All research` covers access.

## Data Flow

`layout.tsx (isAdmin)` -> `AppSidebar`/`MobileBottomNav` -> `getAppNavigationItems/getMobileDockItems/isMoreNavActive` -> render via `@workspace/ui` primitives. `NavRecentResearch` uses `useResearchHistory({limit:8})` and `APP_ROUTES.RESEARCH_SESSION`.

## File Changes

| File | Action | Description |
|------|--------|-------------|
| `apps/web/constants/navigation.ts` | Modify | IA, dock metadata, helpers |
| `apps/web/components/layout/nav-recent-research.tsx` | Create | `SidebarGroupAction`, `All research`, session list, empty CTA |
| `apps/web/components/layout/app-sidebar.tsx` | Modify | Render Research group, Recent Research, Library, Admin, bottom Settings |
| `apps/web/components/layout/mobile-bottom-nav.tsx` | Modify | Explicit dock, isAdmin, More drawer includes Recent Research |
| `apps/web/app/(app)/layout.tsx` | Modify | Pass isAdmin to MobileBottomNav |
| `apps/web/features/__tests__/navigation.test.ts` | Create | Config/helper tests |
| `packages/ui/src/components/app-layout/nav-main.tsx` | Modify | Backward-compatible `label`/group props |

## Interfaces / Contracts

```ts
export interface AppNavigationConfig {
  navMain: AppNavItem[]
  library: AppNavItem[]
  admin: AppNavItem[]
  settings: AppNavItem[]
  projects: AppProjectItem[]
  navSecondary: AppSecondaryItem[]
  mobileDock: readonly string[]
}
```

## Testing Strategy

| Layer | What | Approach |
|-------|------|----------|
| Unit | navigation helpers | Vitest tests for IA, role gate, active states, dock order, More active |
| Type/lint | web package | `pnpm --filter web typecheck`, `pnpm --filter web lint` |

## Risks / Trade-offs

- [Risk] Removing Home from sidebar reduces discoverability of hero landing -> Mitigation: `/` remains routable; authenticated users primarily use research flow.
- [Trade-off] Duplicate Notifications removed from Settings -> cleaner IA; can be revisited if settings IA changes.
