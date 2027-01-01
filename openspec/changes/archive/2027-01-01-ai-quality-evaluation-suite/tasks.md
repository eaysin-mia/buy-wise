# Tasks

## 1. Evaluation Foundation

- [x] 1.1 Add a versioned evaluation fixture schema and loader in the API test
  area; verify valid, missing, and malformed fixtures with focused Vitest tests.
- [x] 1.2 Add deterministic golden fixture collections for English, Bangla,
  Banglish, smartphones, laptops, headphones, exact names/model numbers,
  URLs, ambiguity, constraints, and variant differences; verify fixtures load
  and contain no live values or production data.
- [x] 1.3 Add a versioned quality-threshold configuration for schema pass,
  evidence coverage, matching false positives, critical unsupported claims,
  suite pass, and optional future latency thresholds; verify threshold parsing
  and blocking behavior.
- [x] 1.4 Add evaluation report types or Zod schemas and an ignored report
  output location; verify JSON report validation and privacy-safe fields.

## 2. Query Parsing Evaluation

- [x] 2.1 Evaluate category, brand, model, budget, currency, country, intended
  use, required/preferred/excluded features, priorities, and clarification
  decisions against fixtures; verify field-level and aggregate accuracy.
- [x] 2.2 Evaluate English, Bangla, and Banglish query parsing and JSON/schema
  validation; verify language and structured-output fixture tests pass.
- [x] 2.3 Evaluate ambiguous and out-of-scope fixtures, including no clarification
  for exact names, model numbers, URLs, meta-help, and off-topic input; verify
  clarification and classification metrics.

## 3. Product Matching Evaluation

- [x] 3.1 Evaluate `SAME_PRODUCT`, `DIFFERENT_VARIANT`,
  `DIFFERENT_GENERATION`, `BUNDLE`, `REFURBISHED_OR_USED`, and
  `INSUFFICIENT_INFO` fixtures against existing matching rules; verify
  classification accuracy and false-positive rate.
- [x] 3.2 Add false-positive merge fixtures for brand/model conflicts,
  generation conflicts, variant conflicts, and accessory/spare-part titles;
  verify these fixtures block the quality gate.

## 4. Evidence Grounding Evaluation

- [x] 4.1 Evaluate valid evidence IDs, missing IDs, unsupported numbers,
  unsupported specifications, stale evidence, and conflicting sources against
  existing Evidence Gate behavior; verify coverage and claim counts.
- [x] 4.2 Evaluate supported, partial, and unverified claim counting plus
  verified-number injection and evidence-ID limits; verify unsupported/oversized
  evidence fixtures fail safely.
- [x] 4.3 Add stale-data and source-conflict fixture metrics; verify stale-data
  rate and conflict counts are calculated only from fixture observations.

## 5. Provider Behavior Evaluation

- [x] 5.1 Evaluate mocked provider success, 429, timeout, fallback, JSON parse
  failure, retry count, bounded execution, and structured timing behavior;
  verify each provider case passes or fails its intended fixture.
- [x] 5.2 Verify provider success/fallback rates, retry counts, failure count,
  source-failure rate, and fallback count are calculated from observed fixture
  results rather than estimates.
- [x] 5.3 Add privacy assertions for provider and evaluation logs; verify raw
  prompts, credentials, response bodies, raw queries, and personal identifiers
  are absent.

## 6. Review Analysis Evaluation

- [x] 6.1 Evaluate review fixtures for pros, concerns, themes, sentiment,
  recurring issues, customer/professional/community distinction, and
  low-count isolated reports; verify existing review analysis and Evidence
  Gate behavior.
- [x] 6.2 Add unsupported or fabricated issue fixtures and verify they are
  marked unverified or rejected rather than reported as established defects.

## 7. Latency and Cost Instrumentation

- [x] 7.1 Collect P50/P95 research and stage latency from deterministic timing
  observations or real opt-in observations; verify unavailable values are
  reported as unavailable rather than estimated.
- [x] 7.2 Collect provider latency, outcome, fallback count, completion count,
  failure count, and source-failure observations; verify privacy-safe
  correlation fields and no raw content.
- [x] 7.3 Record provider cost only when a provider exposes a supported reliable
  value; verify unsupported cost fields are omitted and no cost value is
  fabricated.

## 8. CLI Report and Quality Gate

- [x] 8.1 Add a human-readable evaluation summary and structured JSON report;
  verify report content, fixture failures, metric values, and threshold results.
- [x] 8.2 Implement quality-gate exit codes (`0` pass, `1` fail) and verify
  pass/fail behavior in focused Vitest tests.
- [x] 8.3 Add package scripts for the normal deterministic evaluation and an
  explicitly opt-in live-provider smoke test; verify normal tests make no live
  provider or website calls.
- [x] 8.4 Save report output outside source code or under an ignored report
  location; verify generated reports are not tracked as source.

## 9. Documentation

- [x] 9.1 Update README or add a dedicated evaluation guide with fixture format,
  metric definitions, threshold interpretation, and package scripts.
- [x] 9.2 Document live-provider opt-in setup, deterministic/no-production-data
  guarantees, privacy constraints, and safe prompt/model update workflow.
- [x] 9.3 Update `PLAN.md` or the appropriate implementation checklist only after
  implementation verification; verify the roadmap entry matches delivered scope.

## 10. Repository Validation

- [x] 10.1 Run focused fixture, query, matching, evidence, provider, review,
  report, and privacy tests; verify the relevant API test command passes.
- [x] 10.2 Run `pnpm lint` and verify it passes with zero errors.
- [x] 10.3 Run `pnpm typecheck` and verify it passes with zero errors.
- [x] 10.4 Run `pnpm test`; if the complete suite is too expensive, run the
  relevant API evaluation tests and document the exact command and result.
- [x] 10.5 Run `pnpm build` and verify it passes.

## Workflow follow-up

- Archive this change after implementation review and verification are complete.
