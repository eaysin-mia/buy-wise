# web/domain-ui-and-tokens Specification

## Purpose

Defines BuyWise semantic domain tokens in `@workspace/ui` and reusable evidence-aware pricing, specification, seller, comparison, and research UI components in `apps/web`.

## Requirements

### Requirement: Semantic domain tokens extend @workspace/ui globals.css
`packages/ui/src/styles/globals.css` SHALL extend existing `--success`, `--warning`, `--info`, and `--destructive` tokens with BuyWise `--kind-*`, `--price-*`, `--fresh`/`--aging`/`--stale`, and `-subtle` variables in `:root`, `.dark`, and `@theme inline`.

#### Scenario: Status and evidence badges pair semantic tokens with icons and text
- **WHEN** `PriceStatusBadge`, `FreshnessStamp`, or `ClaimKindBadge` renders in light or dark mode
- **THEN** each state uses semantic `@workspace/ui` tokens alongside an icon and descriptive text label without manual `dark:` color overrides

### Requirement: Domain components compose @workspace/ui primitives with evidence and neutral uncertainty
`apps/web/components/` and `apps/web/features/` SHALL compose `@workspace/ui` primitives (`StatusState`, `Empty`, `Alert`, `Card`, `Badge`, `ToggleGroup`, `FieldGroup`/`Field`, `DescriptionList`, `DataTable`, `Chart`) to implement pricing, seller, spec, comparison, and state components backed by `@buywise/dtos`.

#### Scenario: Missing or unverified data renders UnverifiedNote instead of guesses
- **WHEN** a claim has `support: "UNVERIFIED"` or price history status is `"INSUFFICIENT_DATA"`
- **THEN** the UI renders `UnverifiedNote` (`"Information not verified"` or `"Not enough price history yet"`) via semantic `@workspace/ui` components instead of fabricated numbers or empty dashes

#### Scenario: SellerTable discloses affiliates and routes outbound clicks via /v1/out/:id
- **WHEN** `SellerTable` renders offers including a listing with `isAffiliate: true`
- **THEN** outbound links target `/v1/out/:listingId` with `rel="noopener noreferrer sponsored"` and render `AffiliateDisclosure`

### Requirement: ResearchComposer, ResearchProgress, ReportView, and ResearchChat compose shadcn chat and trace primitives
`apps/web/features/research/components/` SHALL compose `InputGroup` + `CommandGroup` for `ResearchComposer` (`@` mentions and deterministic `/` slash actions with `44px` tap targets), `Trace`/`TraceLine` + `FieldGroup` for `ResearchProgress` (`2s` polling + clarifications), and `MessageScroller`/`Message`/`Bubble`/`Marker`/`Trace` for `ResearchChat`.

#### Scenario: ResearchComposer submits structured mentions or routes deterministic slash actions
- **WHEN** a user attaches `@`-mentioned products or triggers a supported slash action (`/compare`, `/alternatives`, `/prices`, `/specs`, `/reviews`, `/refresh`, `/url`)
- **THEN** `ResearchComposer` attaches structured `{ productId, variantId? }` references or routes the slash action deterministically in code without relying on LLM parsing
