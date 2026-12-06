# Tasks

## 1. Marketing Header (`SiteHeader` & Navigation Config)

- [x] 1.1 Update `siteConfig.navItems` in `apps/web/constants/config.ts` to remove `"Home"` and expose `Search`, `Research`, and `Compare` using `APP_ROUTES`; verify `pnpm --filter web typecheck` passes.
- [x] 1.2 Update `apps/web/components/site-header.tsx` to add a `BuyWise` brand link (`APP_ROUTES.HOME`) on the left and remove `<CommandMenu />` (removing `apps/web/components/command-menu.tsx` if unreferenced), verifying desktop `MainNav` and `MobileNav` render without `"Search documentation..."`.

## 2. Landing Page Capability Cards (`HomeResearchHero`)

- [x] 2.1 Update `MESSAGES.home.entryCards` and `capabilitiesTitle` in `apps/web/constants/messages.ts` with clear, PRD-aligned copy for all 6 BuyWise pillars (including Price History & Discounts, Price Drop Alerts & Notifications, and Personalized Fit & Preferences).
- [x] 2.2 Update `HOME_CAPABILITY_CARDS` in `apps/web/features/research/components/home-research-hero.tsx` to render a 3x2 `Card` capability grid (`max-w-4xl`) with icon badges; update unit tests in `apps/web/features/research/__tests__/research-components.test.tsx` and run `pnpm --filter web test`.

## 3. Verification

- [x] 3.1 Run `pnpm typecheck`, `pnpm lint`, and `pnpm test` across the workspace to confirm zero regressions.
