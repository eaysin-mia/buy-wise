# Spec Delta

## MODIFIED Requirements

### Requirement: Home, filtered search, and URL-synced comparison pages

`apps/web/app/` SHALL implement `/` (`"What are you looking to buy?"` composer and 6 core BuyWise capability cards covering Evidence-Backed Reports, Price History & Discounts, Price Drop Alerts & Notifications, Side-by-Side Comparison, Personalized Fit & Preferences, and Smart Alternatives), `/search` (category/query filtering with mobile filter `Sheet` and unsupported-category `EmptyState`), and `/compare` (`ComparisonGrid` for up to 3 variants stored strictly in `?variantIds=` URL search params).

#### Scenario: Landing page bottom cards explain all core BuyWise capabilities

- **WHEN** a user views `/`
- **THEN** `HomeResearchHero` renders a 3x2 capability card grid covering Evidence-Backed Reports, Price History & Discounts, Price Drop Alerts & Notifications, Side-by-Side Comparison, Personalized Fit & Preferences, and Smart Alternatives

#### Scenario: Unsupported category search shows focused EmptyState

- **WHEN** a search returns zero results for an unsupported category
- **THEN** `/search` renders `EmptyState` stating BuyWise currently focuses on Smartphones, Laptops, and Audio

#### Scenario: Comparison basket persists in ?variantIds= query params up to 3 variants

- **WHEN** a user adds variants to compare from `/p/[slug]` or swaps slots in `/compare`
- **THEN** `/compare?variantIds=a,b,c` updates URL search parameters without using localStorage or sessionStorage

## ADDED Requirements

### Requirement: Marketing header displays BuyWise brand, public navigation, and no template search bar

`SiteHeader` SHALL render a `BuyWise` brand link to `/`, public navigation items (`Search`, `Research`, `Compare`) in `MainNav` and `MobileNav`, `ModeSwitcher`, and `HeaderUser`, without rendering the template `"Search documentation..."` `CommandMenu` input.

#### Scenario: Marketing header omits redundant search bar and Home text link

- **WHEN** a user visits `/` or any `(marketing)` route
- **THEN** `SiteHeader` displays the `BuyWise` brand link to `/`, navigation links (`Search`, `Research`, `Compare`), theme toggle, and user auth control without a `"Search documentation..."` search bar
