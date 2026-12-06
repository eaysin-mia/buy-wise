# Design

## Context

`SiteHeader` (`apps/web/components/site-header.tsx`) is used exclusively by `(marketing)/layout.tsx` (`/`, `/terms`, `/privacy`). Inside `apps/web/app/(marketing)/page.tsx`, `HomeResearchHero` centers `ResearchComposer` and `ResearchSuggestions` above a 2x2 grid of `ENTRY_LINKS` cards (`docs/DESIGN.md` §6). The `(app)` workspace uses `AppSidebar` (`apps/web/constants/navigation.ts`), which is intentionally separate and remains untouched. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**
- Remove the misleading `"Search documentation..."` `CommandMenu` from `SiteHeader` so `/` has one clear primary input (`ResearchComposer`).
- Give `SiteHeader` a `BuyWise` brand link to `/` and keep public top-level nav strictly to `Search`, `Research`, and `Compare`.
- Make the 4 bottom cards in `HomeResearchHero` accurately communicate BuyWise's core value propositions with 4 non-overlapping actions.

**Non-Goals:**
- Modifying `(app)` `AppSidebar`, `AppHeader`, or `apps/web/constants/navigation.ts`.
- Adding auth-gated links (such as `/watchlist`) to the public marketing header or landing cards.
- Modifying backend APIs or database schemas.

## Decisions

1. **Remove `<CommandMenu />` from `SiteHeader`**
   - *Rationale:* `CommandMenu` displays `"Search documentation..."` and duplicates navigation already present in `MainNav` and `ResearchComposer`. Removing it keeps the marketing header clean and focused.
   - *Alternative considered:* Renaming `CommandMenu` to `"Search products..."` — rejected because `HomeResearchHero` already centers `ResearchComposer` on `/` and `Search` is one click away in `MainNav`.

2. **Public-only `SiteHeader` nav (`BuyWise` brand + `Search`, `Research`, `Compare`)**
   - *Rationale:* Keeps `(marketing)` and `(app)` boundaries clean: `Watchlist` and `Notifications` belong in the authenticated `AppSidebar` workspace, while `SiteHeader` exposes public discovery routes and `HeaderUser` (`Sign in` / `UserButton`). Replacing the `"Home"` nav link with the `BuyWise` brand link matches industry standard navigation and `AppSidebar`.

3. **4 non-overlapping capability cards in `HomeResearchHero`**
   - *Rationale:* Preserves the 2x2 balanced grid specified in `docs/DESIGN.md` §6 (`research`, `compare`, `alternatives`, `find for needs`) while eliminating the duplicate `/research` link:
     - `Evidence-Backed Reports` → `/research`
     - `Compare Variants` → `/compare`
     - `Search & Alternatives` → `/search`
     - `Match Your Needs` → focuses the hero `ResearchComposer` textarea (and optionally pre-fills a starter prompt if empty) so users immediately understand they can type budget/priorities directly on `/`.

## Risks / Trade-offs

- **Unused `CommandMenu` file:** Check if `apps/web/components/command-menu.tsx` is imported anywhere else before removing or leaving it; delete if unreferenced to avoid dead code.
- **Controlled/uncontrolled composer focus:** Focusing `ResearchComposer` from the 4th card requires passing a `textareaRef` or callback prop to `ResearchComposer` cleanly without breaking `/research` or `/research/[id]` usages.
