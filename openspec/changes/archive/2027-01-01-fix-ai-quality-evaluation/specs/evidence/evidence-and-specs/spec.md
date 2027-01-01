# Spec Delta

## MODIFIED Requirements

### Requirement: Deterministic spec resolution
The system SHALL compute resolved `specs` on `product` (and `productVariant` when variant-scoped) from `ACTIVE` `SPECIFICATION` evidence: `VERIFIED` when independent sources agree or manufacturer claim aligns with independent measurement; `SINGLE_SOURCE` when only one non-AI source exists; `CONFLICTING` when sources disagree (preserving both `claimed` and `measured` values); and `UNVERIFIED` when only AI-derived or low-confidence weak evidence exists. Evaluation SHALL measure coverage and stale/conflicting grounding outcomes.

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

#### Scenario: Stale or conflicting evidence is measurable
- **WHEN** fixtures contain stale evidence or conflicting claimed/measured values
- **THEN** the evaluator records stale-data rate and preserves supported,
  partial, and unverified claim counts without silently choosing one conflicting value
