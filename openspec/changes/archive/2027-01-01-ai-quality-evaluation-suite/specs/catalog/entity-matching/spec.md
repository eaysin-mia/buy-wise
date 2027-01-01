# Spec Delta

## MODIFIED Requirements

### Requirement: Deterministic identifier and attribute matching
The matching system SHALL evaluate candidate products using scoped `productIdentifier` lookups (`GTIN`, `MPN`, `MODEL_NUMBER`, `SKU`, `MARKETPLACE_ID`) first, then normalized brand, product name/model, and variant option keys (`color`, `storage`, `ram`, etc.). Golden evaluation SHALL measure classification accuracy and false-positive merges across exact and conflicting fixtures.

#### Scenario: Exact GTIN and variant option match auto-accepts
- **WHEN** an ingested offer matches a unique `productIdentifier` (`GTIN`) and its extracted attributes match one product variant above the auto-accept confidence threshold
- **THEN** the listing is linked with `match.state = "AUTO_ACCEPTED"`, `match.method = "IDENTIFIER_EXACT"`, and `match.result = "SAME_PRODUCT"`

#### Scenario: Conflicting GTIN or title mismatch routes to review queue
- **WHEN** an identifier lookup collides or an offer's title contradicts the matched product's brand/model
- **THEN** the listing is saved with `match.state = "NEEDS_REVIEW"`, candidate variant IDs, explanatory `match.reasons`, and a `SPEC_MISMATCH` flag instead of auto-accepting

#### Scenario: Matching fixture reports false positives
- **WHEN** the evaluator compares fixture candidates to `SAME_PRODUCT`,
  `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`,
  `REFURBISHED_OR_USED`, or `INSUFFICIENT_INFO` expectations
- **THEN** it reports aggregate accuracy and false-positive merge rate and blocks
  any false-positive merge fixture

### Requirement: Bundle, condition, and accessory isolation
The matching system SHALL classify bundles (`BUNDLE`) and non-new offers (`REFURBISHED_OR_USED`) distinctly, and SHALL reject standalone accessory or spare-part listings (`ACCESSORY_OR_PART`) from matching the main hardware product. Evaluation fixtures SHALL verify that bundle, condition, and variant conflicts do not corrupt headline price matching.

#### Scenario: Standalone accessory or spare part is rejected from main product
- **WHEN** an offer title describes a case, cable, replacement earpad, or charger rather than the hardware device
- **THEN** matching marks it excluded (`ACCESSORY_OR_PART` reason) and does not link it to the main product's active offers or price statistics

#### Scenario: Non-new or bundle offer carries neutral warning signals
- **WHEN** a matched offer is refurbished/used or a multi-item bundle
- **THEN** it is flagged (`USED_OR_REFURBISHED`) or marked `match.result = "BUNDLE"` so headline `NEW` variant prices remain isolated

#### Scenario: Variant and model conflict fixture is blocking
- **WHEN** a fixture compares products with mismatched model generations or
  variant options
- **THEN** the evaluator requires the exact classification or
  `INSUFFICIENT_INFO` and reports a false positive if the systems merge it
