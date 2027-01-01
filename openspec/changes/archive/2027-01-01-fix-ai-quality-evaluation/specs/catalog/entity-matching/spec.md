# Spec Delta

## MODIFIED Requirements

### Requirement: Deterministic identifier and attribute matching
The matching system SHALL evaluate candidate products using scoped `productIdentifier` lookups (`GTIN`, `MPN`, `MODEL_NUMBER`, `SKU`, `MARKETPLACE_ID`) first, then normalized brand, product name/model, and variant option keys (`color`, `storage`, `ram`, etc.). Golden evaluation SHALL measure classification accuracy and false-positive merges across exact and conflicting fixtures. The evaluator SHALL compare all applicable fixture oracles, including result, state, confidence, and false-positive intent.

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

#### Scenario: Matching fixture set covers representative classifications
- **WHEN** a golden matching run is prepared
- **THEN** fixtures include same product, different variant, different
  generation, bundle, refurbished/used, insufficient information, accessory
  exclusion, identifier conflict, brand/model conflict, and false-positive merge

#### Scenario: Incorrect result or state fails the fixture
- **WHEN** existing deterministic matching rules return a result or state that
  differs from the fixture oracle
- **THEN** the fixture is reported as failed and matching accuracy is reduced;
  the fixture must be corrected only if it contradicts verified behavior

#### Scenario: Incorrect result or state fails the fixture
- **WHEN** existing deterministic matching rules return a result or state that
  differs from the fixture oracle
- **THEN** the fixture is reported as failed and matching accuracy is reduced;
  the fixture must be corrected only if it contradicts verified behavior

#### Scenario: Matching fixture set covers representative classifications
- **WHEN** a golden matching run is prepared
- **THEN** fixtures include same product, different variant, different
  generation, bundle, refurbished/used, insufficient information, accessory
  exclusion, identifier conflict, brand/model conflict, and false-positive merge

#### Scenario: Matching fixture reports false positives
- **WHEN** the evaluator compares fixture candidates to `SAME_PRODUCT`,
  `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`,
  `REFURBISHED_OR_USED`, or `INSUFFICIENT_INFO` expectations
- **THEN** it reports aggregate accuracy and false-positive merge rate and blocks
  any false-positive merge fixture

#### Scenario: Incorrect result or state fails the fixture
- **WHEN** existing deterministic matching rules return a result or state that
  differs from the fixture oracle
- **THEN** the fixture is reported as failed and matching accuracy is reduced;
  the fixture must be corrected only if it contradicts verified behavior

#### Scenario: Matching fixture reports false positives
- **WHEN** the evaluator compares fixture candidates to `SAME_PRODUCT`,
  `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`,
  `REFURBISHED_OR_USED`, or `INSUFFICIENT_INFO` expectations
- **THEN** it reports aggregate accuracy and false-positive merge rate and blocks
  any false-positive merge fixture

#### Scenario: Matching fixture set covers representative classifications
- **WHEN** a golden matching run is prepared
- **THEN** fixtures include same product, different variant, different
  generation, bundle, refurbished/used, insufficient information, accessory
  exclusion, identifier conflict, brand/model conflict, and false-positive merge

#### Scenario: Matching fixture reports false positives
- **WHEN** the evaluator compares fixture candidates to `SAME_PRODUCT`,
  `DIFFERENT_VARIANT`, `DIFFERENT_GENERATION`, `BUNDLE`,
  `REFURBISHED_OR_USED`, or `INSUFFICIENT_INFO` expectations
- **THEN** it reports aggregate accuracy and false-positive merge rate and blocks
  any false-positive merge fixture
