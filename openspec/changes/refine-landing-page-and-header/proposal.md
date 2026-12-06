# Proposal

## Why

The BuyWise landing page (`/`) and marketing header (`SiteHeader`) currently contain template leftovers and redundant entry points:
1. `SiteHeader` renders `CommandMenu` labeled `"Search documentation..."`, which is a template artifact that misleads users and competes with the hero `ResearchComposer`.
2. `SiteHeader` lacks a `BuyWise` brand link on the left and uses a `"Home"` text link in `siteConfig.navItems`.
3. On `HomeResearchHero`, the 4 bottom entry cards (`ENTRY_LINKS`) have overlapping destinations: both `"Deep Research"` and `"Find for Your Needs"` link to `/research`, while `"Find Alternatives"` links to `/search` without mentioning catalog search or local price intelligence.

## What Changes

- **Clean up `SiteHeader`:** Add a `BuyWise` brand link to `/` (`APP_ROUTES.HOME`), remove `<CommandMenu />` (and its `"Search documentation..."` template copy), and keep `siteConfig.navItems` focused on the 3 public discovery routes: `Search` (`/search`), `Research` (`/research`), and `Compare` (`/compare`). Leave `(app)` `AppSidebar` unchanged.
- **Refine `HomeResearchHero` 4 bottom capability cards:** Align `MESSAGES.home.entryCards` and `ENTRY_LINKS` with `docs/DESIGN.md` §6 and `docs/PRD.md` so each card explains a distinct core capability and triggers a distinct action:
  1. **Evidence-Backed Reports** (`/research`) — structured verdicts with cited specs, reviews, and trade-offs.
  2. **Compare Variants** (`/compare`) — side-by-side comparison of up to 3 variants.
  3. **Search & Alternatives** (`/search`) — browse verified phones, laptops, and audio with local prices and alternatives.
  4. **Match Your Needs** (focuses/pre-fills `ResearchComposer` on `/`) — guides users directly into describing budget and priorities in the hero composer instead of duplicating the `/research` link.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `web/research-and-discovery-pages`: Update `SiteHeader` (brand link, `Search`/`Research`/`Compare` nav, remove `"Search documentation..."` `CommandMenu`) and refine the 4 landing-page entry cards on `/` so each has a distinct capability description and non-overlapping action.

## Impact

- `apps/web/components/site-header.tsx`
- `apps/web/constants/config.ts` (`siteConfig.navItems`)
- `apps/web/constants/messages.ts` (`MESSAGES.home.entryCards`)
- `apps/web/features/research/components/home-research-hero.tsx` (`ENTRY_LINKS` + composer focus/prefill action)
- `apps/web/features/research/__tests__/research-components.test.tsx` (unit tests for `HomeResearchHero` and `SiteHeader`)
