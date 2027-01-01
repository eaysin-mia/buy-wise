# evidence/evidence-and-specs Specification

## Purpose
Store deduplicated, source-attributed evidence claims and deterministically resolve product and variant specifications with conflict preservation and retraction support.

## Requirements

### Requirement: Deduplicated evidence store with supersession
The system SHALL store `evidence` records keyed by unique `dedupeKey` (`hash(sourceId|url|subject|subjectKey|value)`), preserving `claimKind`, `claim` (<= 500 chars), normalized/raw `value`, `confidence`, `status` (`ACTIVE`, `SUPERSEDED`, `DISPUTED`, `RETRACTED`), and `observedAt`.

#### Scenario: Re-seeing unchanged evidence updates observedAt
- **WHEN** an incoming evidence item has the same `dedupeKey` as an existing `ACTIVE` evidence record
- **THEN** the system updates `observedAt` on the existing record without inserting a duplicate row

#### Scenario: Changed value supersedes prior active claim
- **WHEN** a source reports a changed value for the same `(sourceId, productId, variantId, subject, subjectKey)`
- **THEN** the system inserts the new `ACTIVE` evidence record and marks the prior `ACTIVE` record `SUPERSEDED` with `supersededById`

### Requirement: Deterministic spec resolution
The system SHALL compute resolved `specs` on `product` (and `productVariant` when variant-scoped) from `ACTIVE` `SPECIFICATION` evidence: `VERIFIED` when independent sources agree or manufacturer claim aligns with independent measurement; `SINGLE_SOURCE` when only one non-AI source exists; `CONFLICTING` when sources disagree (preserving both `claimed` and `measured` values); and `UNVERIFIED` when only AI-derived or low-confidence weak evidence exists. Evaluation SHALL measure coverage and stale/conflicting grounding outcomes. Evaluation SHALL measure coverage and stale/conflicting grounding outcomes. Evaluation SHALL measure coverage and stale/conflicting grounding outcomes. Evaluation SHALL measure coverage and stale/conflicting grounding outcomes.

#### Scenario: Retracting evidence triggers spec re-resolution
- **WHEN** an `editor` or `admin` calls `POST /v1/admin/evidence/:id/retract`
- **THEN** the system sets the evidence `status` to `RETRACTED`, logs `EVIDENCE_RETRACT` in `AdminAuditLog`, and recomputes affected `product` / `productVariant` specs

#### Scenario: Stale or conflicting evidence is measurable
- **WHEN** fixtures contain stale evidence or conflicting claimed/measured values
- **THEN** the evaluator records stale-data rate and preserves supported,
  partial, and unverified claim counts without silently choosing one conflicting value

#### Scenario: Evidence coverage uses claims and valid evidence IDs
- **WHEN** a fixture report contains claims and valid/missing evidence references
- **THEN** evidence coverage is calculated from fixture claim and evidence-ID
  outcomes, not from a generic boolean alone

#### Scenario: Unsupported numbers and specifications remain unverified
- **WHEN** a fixture has an unsupported numeric value or specification
- **THEN** the evidence gate marks it unsupported/unverified and increments
  unsupported-claim count

#### Scenario: Evidence outside the valid set is missing
- **WHEN** a claim references an evidence ID not in the fixture's valid
  evidence-ID set
- **THEN** the claim is counted as unsupported and does not improve coverage

#### Scenario: Stale or conflicting evidence is measurable
- **WHEN** fixtures contain stale evidence or conflicting claimed/measured values
- **THEN** the evaluator records stale-data rate and preserves supported,
  partial, and unverified claim counts without silently choosing one conflicting value

#### Scenario: Evidence coverage uses claims and valid evidence IDs
- **WHEN** a fixture report contains claims and valid/missing evidence references
- **THEN** evidence coverage is calculated from fixture claim and evidence-ID
  outcomes, not from a generic boolean alone

#### Scenario: Unsupported numbers and specifications remain unverified
- **WHEN** a fixture has an unsupported numeric value or specification
- **THEN** the evidence gate marks it unsupported/unverified and increments
  unsupported-claim count

#### Scenario: Evidence outside the valid set is missing
- **WHEN** a claim references an evidence ID not in the fixture's valid
  evidence-ID set
- **THEN** the claim is counted as unsupported and does not improve coverage

#### Scenario: Stale or conflicting evidence is measurable
- **WHEN** fixtures contain stale evidence or conflicting claimed/measured values
- **THEN** the evaluator records stale-data rate and preserves supported,
  partial, and unverified claim counts without silently choosing one conflicting value

#### Scenario: Evidence coverage uses claims and valid evidence IDs
- **WHEN** a fixture report contains claims and valid/missing evidence references
- **THEN** evidence coverage is calculated from fixture claim and evidence-ID
  outcomes, not from a generic boolean alone

#### Scenario: Unsupported numbers and specifications remain unverified
- **WHEN** a fixture has an unsupported numeric value or specification
- **THEN** the evidence gate marks it unsupported/unverified and increments
  unsupported-claim count

#### Scenario: Evidence outside the valid set is missing
- **WHEN** a claim references an evidence ID not in the fixture's valid
  evidence-ID set
- **THEN** the claim is counted as unsupported and does not improve coverage

#### Scenario: Stale or conflicting evidence is measurable
- **WHEN** fixtures contain stale evidence or conflicting claimed/measured values
- **THEN** the evaluator records stale-data rate and preserves supported,
  partial, and unverified claim counts without silently choosing one conflicting value

### Requirement: Public product specs and evidence reads
The system SHALL expose `GET /v1/products/:id/specs` (grouped by `specDefinition.group`) and `GET /v1/products/:id/evidence` (cursor-paginated, filterable by `subject`, `subjectKey`, `claimKind`) with optional auth.

#### Scenario: Reading product specs with conflict
- **WHEN** a client requests `GET /v1/products/:id/specs` for a product with conflicting claimed and measured values
- **THEN** the response includes the spec with `status: "CONFLICTING"` and both `claimed` and `measured` entries

### Requirement: Atomic transactional evidence batch persistence during URL ingestion
The evidence system SHALL support recording a batch of extracted specification claims within an active caller transaction so listing, price observation, and extracted evidence writes commit or roll back atomically without partial state.

#### Scenario: Failed spec write rolls back ingestion persistence atomically
- **WHEN** URL ingestion records a seller, listing, price observation, and extracted specification evidence claims inside a single transaction and one evidence write fails
- **THEN** the database transaction rolls back cleanly so no orphaned listing, price observation, or partial evidence subset remains committed

#### Scenario: Successful batch recomputes product specs once per affected target
- **WHEN** URL ingestion commits multiple changed `SPECIFICATION` evidence items for the same product or variant inside one transaction
- **THEN** resolved specs are recomputed once per affected `(productId, variantId)` target before committing
