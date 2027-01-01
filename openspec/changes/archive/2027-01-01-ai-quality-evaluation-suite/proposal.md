# Proposal

## Why

BuyWise's AI pipelines and Evidence Gate determine the correctness of query
understanding, entity matching, review analysis, provider fallback, and
grounded reports, but the repository lacks a repeatable golden-evaluation
suite that measures those behaviors across regressions. A versioned fixture
and quality gate will make prompt and model changes reviewable without relying
on ad hoc live-provider checks or production user data.

## What Changes

- Add deterministic golden fixture collections covering product searches,
  exact names/model numbers, URLs, ambiguity, constraints, variants,
  conflicting/stale/unsupported evidence, and English, Bangla, and Banglish
  input across smartphones, laptops, and headphones.
- Evaluate query parsing, product matching, evidence grounding, review
  analysis, provider fallback/retry/timeout behavior, structured JSON output,
  and privacy-safe provider/research telemetry.
- Add measurable P50/P95 latency and provider outcome/cost observations plus
  fixture-derived accuracy, false-positive, coverage, unsupported-claim,
  schema, stale-data, source-failure, and suite-pass metrics.
- Add versioned threshold configuration and a CLI report with human-readable
  and JSON output, ignored report artifacts, pass/fail quality gates, and
  exit codes `0`/`1`.
- Keep normal evaluation offline and deterministic; make live-provider smoke
  tests opt-in and prohibit production user data, credentials, raw prompts,
  provider bodies, and reviewer identifiers.

## Capabilities

### New Capabilities

- `ai-quality-evaluation`: Deterministic golden evaluation, quality gates,
  CLI reporting, latency/cost observations, and privacy-safe AI regression
  measurement.

### Modified Capabilities

- `ai-provider-and-gating`: Existing provider and Evidence Gate behavior gains
  measurable fixture-based success/fallback, schema, grounding, retry, timeout,
  evidence-ID, and privacy acceptance criteria.
- `catalog/entity-matching`: Existing matching behavior gains measurable
  false-positive, classification, variant-conflict, and insufficient-information
  evaluation criteria.
- `evidence/evidence-and-specs`: Existing evidence behavior gains fixture-based
  stale/conflict/unsupported-grounding and coverage acceptance criteria.
- `research/session-and-orchestration`: Existing research execution gains
  measured completion/stage latency, provider latency/fallback, failure, stale,
  source-failure, and privacy-safe instrumentation acceptance criteria.

## Impact

- `apps/api`: Vitest evaluation assets, existing AI/matching/evidence/research
  unit/integration coverage, and a CLI entrypoint or package script
- `apps/api/src/modules/<domain>/`: Reuse existing application/domain services;
  no separate evaluation framework or production-pipeline redesign
- `packages/dtos`: Reuse existing AI/matching/evidence/research contracts and
  add evaluation report/threshold types only if shared across boundaries
- `package.json` scripts: Add deterministic evaluation and opt-in live smoke
  commands
- Documentation: README or a dedicated evaluation guide, threshold configuration,
  fixture format, privacy rules, live smoke setup, and metric interpretation
- Storage: Write report output outside source code or under an ignored report
  location; no production database or live provider in normal tests
