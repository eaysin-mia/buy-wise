# Spec Delta

## ADDED Requirements

### Requirement: Price-aggregator source classification and monetization disclosure
The `source` registry SHALL classify list/blog price aggregators (such as MobileDokan and bdstall) as `SourceType: PRICE_AGGREGATOR` with lower default price trust than live retailer pages, and SHALL record `monetization` (`NONE | AFFILIATE | SPONSORED | UNKNOWN`) on every source.

#### Scenario: Discovered affiliate review site records monetization
- **WHEN** an ingested review page carries an affiliate disclosure (e.g. Amazon Associates)
- **THEN** `source.monetization` is persisted as `AFFILIATE` and surfaced on report citations
