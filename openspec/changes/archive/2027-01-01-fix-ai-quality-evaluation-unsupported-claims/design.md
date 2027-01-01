# Design

## Context

The evidence evaluator previously incremented `unsupportedClaimCount` whenever
it found a claim with no valid evidence ID. That made deliberately unsupported
fixtures contribute to the global unsupported-claim metric and suite pass rate.

## Goals / Non-Goals

**Goals:**
- Preserve strict evidence fixture expectations.
- Make unsupported-claim counting independent of expected UNVERIFIED outcomes.
- Keep evidence coverage claim-based and blocking thresholds unchanged.

**Non-Goals:**
- No Evidence Gate production-rule changes.
- No fixture values or valid evidence IDs invented.
- No matching, provider, threshold, or live-provider changes.

## Decisions

Use the claim's expected support state in the oracle:

- `SUPPORTED` or `PARTIAL` claims with valid, resolved evidence remain supported.
- `SUPPORTED` or `PARTIAL` claims without valid evidence or with unresolved
  placeholders contribute to the unsupported-claim metric.
- `UNVERIFIED` claims and missing evidence are valid negative fixture outcomes
  and do not represent an unexpected supported-claim failure.

Oracle validation and the global unsupported-claim metric are separate so the
three negative evidence fixtures can pass while supported claims remain strict.

## Risks / Trade-offs

- **Risk:** A malformed fixture could mark a missing ID as UNVERIFIED and
  bypass coverage. **Mitigation:** Fixture schema and focused tests validate
  the expected support state and valid evidence ID set.
- **Risk:** PARTIAL fixture claims could be misclassified. **Mitigation:** Valid
  claims count toward coverage independently of missing claims.
