# Spec Delta

## ADDED Requirements

### Requirement: Resolved specs persistence from evidence
The `catalog` module SHALL provide repository support for `EvidenceDomain` to atomically update resolved `specs` on `product` and `productVariant` documents whenever evidence is added or retracted.

#### Scenario: Product specs reflect resolved evidence
- **WHEN** `EvidenceDomain` resolves specs for a product
- **THEN** `product.specs` is updated with the resolved entries (`key`, `label`, `value`, `status`, `evidenceIds`, `claimed`, `measured`)
