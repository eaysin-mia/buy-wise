# Spec Delta

## ADDED Requirements

### Requirement: Atomic transactional evidence batch persistence during URL ingestion
The evidence system SHALL support recording a batch of extracted specification claims within an active caller transaction so listing, price observation, and extracted evidence writes commit or roll back atomically without partial state.

#### Scenario: Failed spec write rolls back ingestion persistence atomically
- **WHEN** URL ingestion records a seller, listing, price observation, and extracted specification evidence claims inside a single transaction and one evidence write fails
- **THEN** the database transaction rolls back cleanly so no orphaned listing, price observation, or partial evidence subset remains committed

#### Scenario: Successful batch recomputes product specs once per affected target
- **WHEN** URL ingestion commits multiple changed `SPECIFICATION` evidence items for the same product or variant inside one transaction
- **THEN** resolved specs are recomputed once per affected `(productId, variantId)` target before committing
