# web Specification

## Purpose
TBD - created by archiving change phase-5-polish-and-phase-6-hardening. Update Purpose after archive.

## Requirements

### Requirement: Product Detail Watchlist and Alert Actions
The product detail page (`/p/[slug]`) SHALL provide **Save to Watchlist** and **Set Alert** actions for the currently selected variant using `@workspace/ui` `Button` (`size="sm"`), `Dialog`, and `AlertForm`, prompting anonymous users to sign in when `403` is returned.

#### Scenario: User sets a price alert from a product page
- **WHEN** a signed-in user clicks **Set Alert** on `/p/[slug]` and submits `AlertForm`
- **THEN** `POST /v1/me/alerts` is called via `useCreatePriceAlert` with an `Idempotency-Key` header and the dialog closes on success

### Requirement: Alternative, Issue, and Review Theme Components
`apps/web` SHALL provide `<AlternativeCard />`, `<IssueCard />`, and `<ReviewThemeBar />` composed strictly from `@workspace/ui` primitives (`Card`, `Badge`, `Progress`, `EvidenceChip`, `Money`) following `/shadcn` (`base-nova`) composition rules (no custom CSS, no `space-y-*`, no `min-h-*` button overrides, and `nativeButton={false}` on `Link` triggers).

#### Scenario: Low-confidence issue cluster rendering
- **WHEN** `<IssueCard />` renders an issue cluster with `confidence: "LOW"`
- **THEN** it displays `"Isolated reports"` and cites up to 5 evidence chips

### Requirement: Legacy Styling Removal
All `apps/web` pages and components SHALL use `flex`/`gap-*` instead of legacy `space-y-*` / `space-x-*` utilities and compose `@workspace/ui` primitives without custom typography or height overrides.

#### Scenario: Marketing legal pages layout
- **WHEN** rendering `/privacy` and `/terms`
- **THEN** layout stacks use `flex flex-col gap-*` with zero `space-y-*` classes
