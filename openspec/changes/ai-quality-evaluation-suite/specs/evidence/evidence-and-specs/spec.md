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

#### Scenario: Unsupported claims block the quality gate
- **WHEN** fixtures contain unsupported numeric values, specifications, or claims
  without valid evidence IDs
- **THEN** critical unsupported fixtures fail the gate and the report records
  unsupported-claim count and evidence coverage percentage

### Requirement: Public product specs and evidence reads
The system SHALL expose `GET /v1/products/:id/specs` (grouped by `specDefinition.group`) and `GET /v1/products/:id/evidence` (cursor-paginated, filterable by `subject`, `subjectKey`, `claimKind`) with optional auth. Golden fixtures SHALL include verified evidence IDs and stale/conflicting source observations as deterministic evaluation inputs.

#### Scenario: Reading product specs with conflict
- **WHEN** a client requests `GET /v1/products/:id/specs` for a product with conflicting claimed and measured values
- **THEN** the response includes the spec with `status: "CONFLICTING"` and both `claimed` and `measured` entries

#### Scenario: Evidence coverage is calculated
- **WHEN** a fixture report includes claims and valid evidence references
- **THEN** evidence coverage is calculated only from fixture or verified
  evidence records and unsupported references are counted separately
