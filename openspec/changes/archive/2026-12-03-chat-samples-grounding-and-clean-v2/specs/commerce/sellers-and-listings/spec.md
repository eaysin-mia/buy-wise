# Spec Delta

## ADDED Requirements

### Requirement: Import channel tracking and inflated list-price detection
The `listing` collection and domain rules SHALL store `channel` (`ImportChannel`: `OFFICIAL_DISTRIBUTOR | UNOFFICIAL_IMPORT | UNKNOWN`) separately from `warranty.provider`, store optional `statedUpdatedAt` separately from `lastChangedAt` and `capturedAtKnown`, and automatically flag `INFLATED_LIST_PRICE` when `listPriceMinor` exceeds `priceMinor` by more than 25% or when multiple conflicting list prices appear on the same page.

#### Scenario: Official channel vs seller warranty remain distinct
- **WHEN** an unofficial import listing offers a 1-year shop warranty
- **THEN** `listing.channel` is stored as `UNOFFICIAL_IMPORT` and `listing.warranty.provider` is stored as `SELLER`

#### Scenario: Inflated struck-through price is flagged and never shown as percent off
- **WHEN** a listing has `listPriceMinor: 4690000` and `priceMinor: 3049900`
- **THEN** the listing receives flag `INFLATED_LIST_PRICE` and no `"% off"` calculation is emitted
