# Design

## Context

The current deterministic evaluator uses existing matching and evidence
domain rules but has a small and uneven fixture set. It also keeps some
important thresholds non-blocking and calculates provider metrics by counting
expected outcomes instead of comparing implementations to fixture oracles.
See `proposal.md` for scope and motivation.

## Goals / Non-Goals

**Goals:**
- Make matching accuracy a representative, oracle-driven percentage.
- Make evidence coverage and unsupported claims claim-based.
- Make provider success/fallback measurements implementation/fixture-driven.
- Make weak blocking metrics fail the quality gate and exact exit codes.
- Distinguish fixture-derived metrics from unavailable production/live metrics.

**Non-Goals:**
- Add live-provider calls to normal evaluation.
- Add production database observations or guessed latency/cost values.
- Replace existing matching, Evidence Gate, provider, or research code.
- Add product infrastructure or out-of-scope features.

## Diagnosis

### Matching 50%

The current matching fixtures do not cover the full result/state matrix.
The silver, bundle, and refurbished setups need complete candidate
attributes and expected states. The evaluator must compare both
`matchResult` and applicable `matchState`; false positives must be identified
separately and block even if overall accuracy looks acceptable.

### Evidence 75%

Coverage is currently driven by a `evidenceCoverage` boolean on four
fixtures, producing `3/4`. It does not count claims, valid IDs, missing IDs,
partial support, and numeric placeholders as a formula.

### Provider 66.67%

The provider metric is currently `providerSuccessCount / providerFixtures`,
where timeout is a fixture with a failure outcome. It is not a provider
implementation success measurement. Provider metrics must come from fixture
outcomes that the implementation satisfies, or from an explicitly opt-in live
smoke.

## Decisions

### 1. Define typed fixture structures

Expand the golden fixture schema by fixture kind with explicit expected
oracles:
- Matching: result, state, confidence, falsePositive
- Evidence: claims, evidence IDs, support, stale, conflict, unresolved numeric
- Provider: implementation outcome, retry count, fallback, timeout, JSON
  validity, retry-after, deadline and bounded execution
- Query/review: field or behavior oracles

Malformed fixtures remain loader failures.

### 2. Compute matching accuracy from fixture comparisons

For each matching fixture:
- Run existing `buildMatchDecision`.
- Compare exact applicable fields with the fixture oracle.
- Count one pass only when the result and required state match.
- Compute:
  `matchingAccuracy = passedMatchingFixtures / matchingFixtureCount`
- Compute false-positive rate only from fixtures marked
  `falsePositive: true` that return `AUTO_ACCEPTED` or otherwise merge.

All categories will be represented: same product, variant, generation, bundle,
refurbished/used, insufficient information, accessory exclusion, identifier
conflict, brand/model conflict, and false-positive merge.

### 3. Compute evidence coverage from claims

For each evidence fixture:
- Count claims.
- Count claims whose evidence IDs belong to the fixture's valid ID set.
- Count stale and conflicting claims separately.
- Count unsupported claims by missing, invalid, stale, conflicting, or
  unresolved numeric/specification semantics according to the fixture.

Evidence coverage:
`supportedClaimCount / totalClaimCount`

Unsupported count is a separate integer. Unresolved typed placeholders remain
UNVERIFIED and never improve coverage.

### 4. Model provider outcomes from implementation observations

Normal provider fixtures run through mocked `LlmPort`/`LlmRouterService`
behavior and existing error/parser/routing code:
- success
- 429 + Retry-After
- 429 without Retry-After
- timeout
- invalid JSON
- schema-invalid JSON
- fallback success
- retry exhaustion
- deadline exhaustion
- privacy-safe no-body logging

Provider success/fallback metrics are:
- Fixture success: fixtures whose actual implementation outcome equals their
  oracle.
- Fixture fallback: fallback fixtures whose primary and secondary outcomes
  match.
- Live success/fallback: only from opt-in smoke observations.

Provider `success=66.67%` is no longer the normal value because timeout,
invalid JSON, exhaustion, and deadline fixtures are classified as expected
failures, not successes. The provider suite reports pass/failure per fixture
and provider success as implementation fixture pass rate.

### 5. Use one threshold gate

Blocking thresholds:
- `matchingFalsePositiveRate`
- `unsupportedClaimCount`
- `suitePassRate`
- `matchingAccuracy`
- `evidenceCoverage`
- `jsonSchemaPassRate`

Provider success/fallback thresholds remain versioned and realistic. They
block only after deterministic fixtures are representative. Provider success
is initially a fixture pass rate, not a live-provider estimate.

No latency threshold is set until real or explicitly representative timing
observations exist.

### 6. Separate report sources

The report will include explicit source classification:
- `fixtureDerived`
- `unavailable`
- `liveProviderSmoke`
- `noLiveProviderObservations`

P50/P95, cost, completion, and failure remain null/unavailable unless a real
observation exists.

## Risks / Trade-offs

- **Small fixture set** → Matching/evidence/provider thresholds stay
  conservative and fixture additions are reviewed.
- **False-positive fixtures** → A critical false positive blocks independent
  of aggregate accuracy.
- **Provider nondeterminism** → Normal suite uses mocks; opt-in smoke alone
  produces live observations.
- **Fixture complexity** → Typed fixture oracles reduce ambiguous booleans.
- **Baseline changes** → Threshold updates require documented fixture/version
  changes, not silent threshold relaxation.

## Migration Plan

1. Replace generic fixture booleans with typed matching/evidence/provider
   expectations.
2. Expand golden fixtures and correct oracle mismatches.
3. Consolidate metric calculation and threshold evaluation in one runner.
4. Update provider implementation tests and privacy assertions.
5. Make blocking thresholds and exact exit codes testable.
6. Run evaluation, API tests, lint, typecheck, and build.
