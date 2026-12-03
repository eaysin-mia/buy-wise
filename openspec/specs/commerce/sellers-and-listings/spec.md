# commerce/sellers-and-listings Specification

## Purpose
Manage seller profiles, deduplicated product listings across conditions and countries, editor match moderation, and safe affiliate-aware outbound redirects.

## Requirements

### Requirement: Seller profiles and listing deduplication
The system SHALL store `seller` records (unique `slug` and partial unique `(sourceId, externalId)`) and `listing` records keyed by unique `listingKey` (`sourceId|sellerId|externalId_or_canonicalUrl`) with stripped `canonicalUrl`, `condition`, `country`, `currency`, `current` snapshot, `match` metadata, and non-accusatory `flags`.

#### Scenario: Public product listings read
- **WHEN** a client requests `GET /v1/products/:id/listings` with optional `variantId`, `condition` (`NEW`, `OPEN_BOX`, `REFURBISHED`, `USED`, `NON_NEW`), `sellerType`, `country`, and `sort` (`price`, `total`, `seller`)
- **THEN** the system returns `ACTIVE` matching listings with `outPath` (`/v1/out/:listingId`), `flags`, `isAffiliate`, and `savingsVsNewMinor` computed against the `NEW` `variantPriceSummary.lowestMinor` for non-`NEW` offers

### Requirement: Safe affiliate-aware outbound redirect
The system SHALL expose `GET /v1/out/:listingId` to resolve the target URL (`outboundUrl` or `source.affiliate.linkTemplate` applied to `canonicalUrl` when `source.affiliate.enabled` is true, falling back to `canonicalUrl`), validate `http`/`https` scheme, and return `302` without setting tracking cookies or storing click logs.

#### Scenario: Affiliate disabled fallback
- **WHEN** a user requests `GET /v1/out/:listingId` for an active listing whose source has `affiliate.enabled = false`
- **THEN** the system returns `302` redirecting to `listing.canonicalUrl`

### Requirement: Editor listing moderation queue
The system SHALL expose `GET /v1/admin/listings` (defaulting to `match.state=NEEDS_REVIEW`), `POST /v1/admin/listings/:id/match`, `POST /v1/admin/listings/:id/reject`, `POST /v1/admin/listings/:id/block`, and `POST /v1/admin/listings/:id/unblock` gated to `editor` or `admin` roles, writing `AdminAuditLog` entries (`LISTING_REMATCH`, `LISTING_BLOCK`, `LISTING_UNBLOCK`).

#### Scenario: Confirming a listing match
- **WHEN** an `editor` calls `POST /v1/admin/listings/:id/match` with `{ variantId }`
- **THEN** the system updates `productId`, `variantId`, sets `match.state = "CONFIRMED"`, and records `LISTING_REMATCH` in `AdminAuditLog`

### Requirement: Import channel tracking and inflated list-price detection
The `listing` collection and domain rules SHALL store `channel` (`ImportChannel`: `OFFICIAL_DISTRIBUTOR | UNOFFICIAL_IMPORT | UNKNOWN`) separately from `warranty.provider`, store optional `statedUpdatedAt` separately from `lastChangedAt` and `capturedAtKnown`, and automatically flag `INFLATED_LIST_PRICE` when `listPriceMinor` exceeds `priceMinor` by more than 25% or when multiple conflicting list prices appear on the same page.

#### Scenario: Official channel vs seller warranty remain distinct
- **WHEN** an unofficial import listing offers a 1-year shop warranty
- **THEN** `listing.channel` is stored as `UNOFFICIAL_IMPORT` and `listing.warranty.provider` is stored as `SELLER`

#### Scenario: Inflated struck-through price is flagged and never shown as percent off
- **WHEN** a listing has `listPriceMinor: 4690000` and `priceMinor: 3049900`
- **THEN** the listing receives flag `INFLATED_LIST_PRICE` and no `"% off"` calculation is emitted
