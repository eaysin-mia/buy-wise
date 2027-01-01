# Design

## Context

See `proposal.md` for motivation and scope. BuyWise already uses Vitest, Zod,
provider ports, the Evidence Gate, deterministic matching rules, and
privacy-safe structured provider/research telemetry. The evaluation suite will
reuse those surfaces instead of introducing a separate agent or framework.

## Goals / Non-Goals

**Goals:**
- Load deterministic golden fixtures and evaluate existing AI/domain behavior.
- Report fixture-derived accuracy and privacy-safe latency/provider metrics.
- Apply versioned quality thresholds and produce exit-code-gated reports.
- Keep live providers opt-in and never use production user data.

**Non-Goals:**
- Create an autonomous evaluator or new AI agent.
- Replace Evidence Gate, matching, provider, or research orchestration logic.
- Build a public analytics dashboard or production data collection system.
- Add browser, image, TCO, warranty, or more-provider behavior.

## Decisions

### 1. Use Vitest and existing module tests

The suite will use Vitest test/spec conventions under `apps/api/test/evaluation/`
and focused module `__tests__` directories. External providers and websites
will be mocked. Reusable pure assertions may sit beside the evaluation runner,
but they must not duplicate domain rules or bypass existing services.

### 2. Keep fixtures versioned and deterministic

Fixture JSON will live in an evaluation test directory and include a schema
version, fixture ID, category, language, input, expected oracles, evidence
samples, and severity. Exact expected prices/specifications are forbidden;
all values come from fixture records or existing verified fixture records.
Malformed fixtures and missing required fields fail fixture loading.

The suite will cover:
- Natural-language searches and exact model/URL cases
- Ambiguity and clarification decisions
- Budget/country/currency constraints
- Variant/generation/bundle/refurbished conflicts
- Stale, conflicting, unsupported, and valid evidence
- English, Bangla, and Banglish input
- Smartphones, laptops, and headphones

### 3. Reuse existing service boundaries

Evaluation setup will call existing `AiService`, matching domain rules,
`EvidenceGate` functions, provider/router mocks, and research orchestration
where practical. Fixtures will replace external provider and database values;
the evaluator will not open a production database connection or send fixture
text to live providers.

### 4. Report a bounded metric set

The report will include:
- Query parser accuracy
- Product matching accuracy
- Matching false-positive rate
- Evidence coverage percentage
- Unsupported-claim count
- JSON/schema pass rate
- Provider success/fallback rates
- P50/P95 research latency
- P50/P95 stage/provider latency
- Research completion/failure count
- Stale-data rate
- Source-failure rate
- Test suite pass rate
- Estimated provider cost only when a provider exposes a supported reliable
  value

P50/P95 values are omitted or marked unavailable when no observations exist.
Cost is omitted unless a provider response exposes a supported reliable cost
field. Metrics are never guessed.

### 5. Use versioned thresholds

An evaluation threshold JSON file will define minimums and blockers. Initial
conservative defaults may include:
- Matching false-positive rate: `0`
- Critical unsupported-claim count: `0`
- JSON/schema pass rate: at least `95%`
- Evidence coverage: at least `90%`
- Suite pass rate: `100%`
- Latency thresholds: omitted until measured baselines exist

These are reviewable starting values, not measured production targets.
Threshold changes require a versioned fixture/threshold update.

### 6. Add a package CLI and two report formats

The evaluation package script will run the deterministic Vitest suite, print a
human-readable summary, write a structured JSON report, and preserve the
quality-gate exit status. The JSON report will contain metric values, threshold
results, fixture failures, source counts, and run metadata. It will not contain
credentials, prompt text, provider bodies, raw queries, evidence text, or
reviewer identifiers.

Reports will be written under an ignored `.evaluation/` or dedicated reports
directory outside source fixtures.

### 7. Isolate live-provider smoke tests

A separate opt-in script/environment flag will enable one mocked/live smoke
test. It will require explicit opt-in, use no production user data, and call
only a configured provider with bounded timeout/retries. Normal test commands
will never invoke it.

## Risks / Trade-offs

- **No baseline latency data** → Report P50/P95 unavailable and add thresholds
  only after a measured baseline is reviewed.
- **Fixture maintenance** → Fixture updates are versioned and schema-validated
  so stale or malformed expectations cannot silently pass.
- **Provider nondeterminism** → Normal suite uses mocks; live smoke tests are
  opt-in and excluded from deterministic gates.
- **Small fixture set** → Conservative thresholds are blocking, and fixture
  additions are expected to precede prompt/model changes.
- **Logging redaction failures** → Tests scan emitted telemetry/report fields
  and block on sensitive names or raw content patterns.

## Migration Plan

1. Add fixture schema, initial fixtures, threshold configuration, and report
   types.
2. Add focused Vitest evaluation specs for fixtures and existing domain/AI
   services.
3. Add the CLI summary/JSON writer and quality-gate exit behavior.
4. Update package scripts and evaluation documentation.
5. Run lint, typecheck, tests, and build; record actual metrics and unavailable
   baselines.
6. Prompt/model changes update fixtures and thresholds through review rather
   than weakening the gate silently.
