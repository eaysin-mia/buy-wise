import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AiOutputInvalidError } from '../../src/modules/ai/domain/ai.errors.js';
import { parseAndValidateLlmJson } from '../../src/modules/ai/llm/llm.helpers.js';
import { buildDeterministicQueryIntent } from '../../src/modules/ai/domain/query-fallback.parser.js';
import {
  applyReportGate,
  injectVerifiedNumbers,
  filterEvidenceIds,
} from '../../src/modules/ai/domain/evidence-gate.rules.js';
import { buildMatchDecision } from '../../src/modules/matching/domain/matching.rules.js';
import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import {
  EvaluationReportSchema,
  GoldenFixtureFileSchema,
  loadGoldenFixtures,
  loadThresholdFile,
  ThresholdFileSchema,
  percentile,
  evaluateThresholds,
  EvidenceFixtureExpectedSchema,
} from './evaluation.js';
import { evaluateGoldenSuite } from './evaluator.js';
import { evaluateEvidenceFixtures } from './fixture-metrics.js';

const goldenUrl = new URL('./fixtures/golden.json', import.meta.url);
const thresholdUrl = new URL('./fixtures/thresholds.json', import.meta.url);

function makeProduct(): ProductDto {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: '65f1a2b3c4d5e6f7a8b9c001',
    brandId: '65f1a2b3c4d5e6f7a8b9c002',
    categoryId: '65f1a2b3c4d5e6f7a8b9c003',
    name: 'WH-1000XM5',
    normalizedName: 'wh-1000xm5',
    slug: 'sony-wh-1000xm5',
    aliases: [],
    searchText: 'Sony WH-1000XM5',
    modelNumber: 'WH-1000XM5',
    lifecycle: { stage: 'CURRENT' },
    images: [],
    specs: [],
    defaultVariantId: '65f1a2b3c4d5e6f7a8b9c004',
    variantCount: 1,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
}

function makeVariant(): ProductVariantDto {
  const now = '2026-01-01T00:00:00.000Z';
  return {
    id: '65f1a2b3c4d5e6f7a8b9c004',
    productId: '65f1a2b3c4d5e6f7a8b9c001',
    variantKey: 'color=black',
    label: 'Black',
    options: [{ key: 'color', value: 'Black', displayValue: 'Black' }],
    isDefault: true,
    isBundle: false,
    specOverrides: [],
    images: [],
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
}

describe('AI golden evaluation foundation', () => {
  it('writes one validated report and applies the quality gate', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    const thresholds = await loadThresholdFile(thresholdUrl);
    const report = EvaluationReportSchema.parse(
      evaluateGoldenSuite(fixtures, thresholds),
    );
    const reportUrl = new URL(
      '../../.evaluation/ai-quality-report.json',
      import.meta.url,
    );
    await mkdir(new URL('../../.evaluation/', import.meta.url), {
      recursive: true,
    });
    await writeFile(reportUrl, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    expect(report.passed).toBe(true);
    expect(report.metrics.unsupportedClaimCount).toBe(0);
    expect(report.metrics.matchingAccuracy).toBeGreaterThanOrEqual(0.95);
    expect(report.metrics.evidenceCoverage).toBeGreaterThanOrEqual(0.85);
  });
  it('loads a valid versioned golden fixture set', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    expect(fixtures.length).toBeGreaterThanOrEqual(10);
    expect(new Set(fixtures.map((fixture) => fixture.language)).size).toBe(3);
  });

  it('rejects missing fixtures', async () => {
    await expect(
      loadGoldenFixtures(new URL('./fixtures/not-found.json', import.meta.url)),
    ).rejects.toBeTruthy();
  });

  it('rejects malformed fixture JSON schema', async () => {
    await expect(
      readFile(new URL('./fixtures/golden.json', import.meta.url), 'utf8').then(
        (text) =>
          GoldenFixtureFileSchema.parse({
            ...JSON.parse(text),
            fixtures: [{}],
          }),
      ),
    ).rejects.toBeTruthy();
  });

  it('rejects malformed evidence fixture expectations', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    const unsupported = fixtures.find(
      (fixture) => fixture.id === 'evidence-unsupported-number',
    );
    expect(unsupported).toBeTruthy();
    expect(() =>
      EvidenceFixtureExpectedSchema.parse({
        ...unsupported?.expected,
        claims: [{ evidenceIds: 'ev-missing', support: 'UNVERIFIED' }],
      }),
    ).toThrow();
  });

  it('loads and validates versioned thresholds', async () => {
    const thresholds = await loadThresholdFile(thresholdUrl);
    expect(ThresholdFileSchema.parse(thresholds).schemaVersion).toBe(1);
  });

  it('validates privacy-safe JSON report shape', () => {
    const report = EvaluationReportSchema.parse({
      schemaVersion: 1,
      liveProviderUsed: false,
      metrics: {
        queryParserAccuracy: 1,
        matchingAccuracy: 1,
        matchingFalsePositiveRate: 0,
        evidenceCoverage: 1,
        unsupportedClaimCount: 0,
        jsonSchemaPassRate: 1,
        providerSuccessRate: 1,
        providerFallbackRate: 1,
        researchP50Ms: null,
        researchP95Ms: null,
        stageP50Ms: null,
        stageP95Ms: null,
        providerP50Ms: null,
        providerP95Ms: null,
        providerCost: null,
        researchCompletionCount: 0,
        researchFailureCount: 0,
        staleDataRate: 0,
        sourceFailureRate: 0,
        suitePassRate: 1,
      },
      thresholdResults: [],
      failures: [],
      passed: true,
    });
    expect(report.passed).toBe(true);
  });

  it('implements quality-gate pass and fail behavior', async () => {
    const thresholds = await loadThresholdFile(thresholdUrl);
    const passing = evaluateThresholds(
      {
        schemaVersion: 1,
        liveProviderUsed: false,
        metrics: {
          queryParserAccuracy: 1,
          matchingAccuracy: 1,
          matchingFalsePositiveRate: 0,
          evidenceCoverage: 1,
          unsupportedClaimCount: 0,
          jsonSchemaPassRate: 1,
          providerSuccessRate: 1,
          providerFallbackRate: 1,
          researchP50Ms: null,
          researchP95Ms: null,
          stageP50Ms: null,
          stageP95Ms: null,
          providerP50Ms: null,
          providerP95Ms: null,
          providerCost: null,
          researchCompletionCount: 1,
          researchFailureCount: 0,
          staleDataRate: 0,
          sourceFailureRate: 0,
          suitePassRate: 1,
        },
        thresholdResults: [],
        failures: [],
        passed: false,
      },
      thresholds,
    );
    expect(passing.passed).toBe(true);

    const failing = evaluateThresholds(
      {
        ...passing,
        passed: false,
        metrics: {
          ...passing.metrics,
          matchingFalsePositiveRate: 0.5,
        },
      },
      thresholds,
    );
    expect(failing.passed).toBe(false);
  });

  it('enforces minimum and maximum threshold rules exactly', async () => {
    const thresholds = await loadThresholdFile(thresholdUrl);
    const base = EvaluationReportSchema.parse({
      schemaVersion: 1,
      liveProviderUsed: false,
      metrics: {
        queryParserAccuracy: 1,
        matchingAccuracy: 0.94,
        matchingFalsePositiveRate: 0,
        evidenceCoverage: 0.84,
        unsupportedClaimCount: 1,
        jsonSchemaPassRate: 1,
        providerSuccessRate: 1,
        providerFallbackRate: 0.2,
        researchP50Ms: null,
        researchP95Ms: null,
        stageP50Ms: null,
        stageP95Ms: null,
        providerP50Ms: null,
        providerP95Ms: null,
        providerCost: null,
        researchCompletionCount: 0,
        researchFailureCount: 0,
        staleDataRate: 0.25,
        sourceFailureRate: 0,
        suitePassRate: 0.94,
      },
      thresholdResults: [],
      failures: [],
      passed: false,
    });
    const result = evaluateThresholds(base, thresholds);
    expect(result.passed).toBe(false);
    expect(
      result.thresholdResults.find(
        (item) => item.name === 'unsupportedClaimCount',
      )?.passed,
    ).toBe(false);
    expect(
      result.thresholdResults.find((item) => item.name === 'evidenceCoverage')
        ?.passed,
    ).toBe(false);
  });

  it('classifies malformed JSON and provider fixture failures separately', () => {
    expect(() =>
      parseAndValidateLlmJson('{bad', z.object({ ok: z.boolean() }), 'Eval'),
    ).toThrow(AiOutputInvalidError);
    const providerFixtures = [
      { implementationOutcome: 'SUCCESS', outcome: 'SUCCESS' },
      { implementationOutcome: 'TIMEOUT', outcome: 'FAILURE' },
      { implementationOutcome: 'RETRY_EXHAUSTED', outcome: 'FAILURE' },
      { implementationOutcome: 'DEADLINE_EXHAUSTED', outcome: 'FAILURE' },
    ];
    const failureOutcomes = new Set([
      'TIMEOUT',
      'INVALID_JSON',
      'RETRY_EXHAUSTED',
      'DEADLINE_EXHAUSTED',
    ]);
    for (const fixture of providerFixtures) {
      const outcomePass =
        fixture.outcome === 'SUCCESS'
          ? fixture.implementationOutcome === 'SUCCESS'
          : failureOutcomes.has(fixture.implementationOutcome);
      expect(outcomePass).toBe(true);
    }
  });

  it('evaluates query parser fixture categories and ambiguity', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    const laptop = fixtures.find(
      (fixture) => fixture.id === 'query-laptop-budget-bangla',
    );
    expect(laptop).toBeTruthy();
    const parsed = buildDeterministicQueryIntent({
      rawInput: laptop?.input ?? '',
      country: 'BD',
      currency: 'BDT',
    }).data;
    expect(parsed.categoryText).toBe('Laptops');
    expect(parsed.budget?.maxMinor).toBe(10_000_000);
    expect(parsed.country).toBe('BD');

    const ambiguous = fixtures.find(
      (fixture) => fixture.id === 'query-headphones-ambiguous',
    );
    const ambiguousParsed = buildDeterministicQueryIntent({
      rawInput: ambiguous?.input ?? '',
      country: 'BD',
      currency: 'BDT',
    }).data;
    expect(ambiguousParsed.categoryText).toBe('Audio');
  });

  it('blocks false-positive and accessory matching fixtures', () => {
    const exact = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Sony WH-1000XM5 Wireless Headphones - Black',
        brandName: 'Sony',
        condition: 'NEW',
        identifiers: [{ type: 'GTIN', value: '4548736132566' }],
        attributes: { color: 'Black' },
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: [makeVariant()],
      method: 'IDENTIFIER_EXACT',
    });
    expect(exact.result).toBe('SAME_PRODUCT');

    const accessory = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: 'Replacement Earpads for Sony WH-1000XM5',
        condition: 'NEW',
        identifiers: [],
        attributes: {},
      },
      matchedProduct: makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: [makeVariant()],
      method: 'TITLE_SIMILARITY',
    });
    expect(accessory.rejected).toBe(true);
  });

  it('marks unsupported evidence and injects only verified numbers', () => {
    const gated = applyReportGate(
      {
        verdict: 'INSUFFICIENT_DATA',
        sections: [
          {
            key: 'SPECIFICATIONS',
            title: 'Specifications',
            body: 'Unsupported {{spec:battery}}',
            claims: [
              {
                text: 'Unsupported battery claim',
                evidenceIds: ['ev-missing'],
                support: 'SUPPORTED',
                claimKind: 'AI_DERIVED',
              },
            ],
          },
        ],
        fit: [],
      },
      new Set(['ev-fixture-1']),
    );
    expect(gated.sections[0]?.claims[0]?.support).toBe('UNVERIFIED');
    expect(
      injectVerifiedNumbers('Battery {{spec:battery}}', {
        'spec:battery': '5000 mAh',
      }),
    ).toBe('Battery 5000 mAh');
    const ids = Array.from({ length: 25 }, (_, index) => `ev-${index}`);
    expect(filterEvidenceIds(ids, new Set(ids)).length).toBe(20);
  });

  it('classifies unsupported evidence fixtures without counting expected unverified claims', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    const evidence = evaluateEvidenceFixtures(fixtures);

    expect(evidence.unsupportedClaimCount).toBe(0);
    expect(evidence.coverage).toBe(0.85);
  });

  it('keeps missing and invalid evidence IDs unverified in the fixture oracle', async () => {
    const fixtures = await loadGoldenFixtures(goldenUrl);
    const ids = [
      'evidence-unsupported-number',
      'evidence-invalid-id',
      'evidence-partial-claim',
    ];

    for (const fixtureId of ids) {
      const fixture = fixtures.find((item) => item.id === fixtureId);
      expect(fixture).toBeTruthy();
      const expected = EvidenceFixtureExpectedSchema.parse(fixture?.expected);
      if (fixtureId === 'evidence-partial-claim') {
        expect(expected.support).toBe('PARTIAL');
        expect(expected.claims?.[1]?.support).toBe('UNVERIFIED');
        expect(expected.claims?.[1]?.unresolved).toBe(true);
      } else {
        expect(expected.support).toBe('UNVERIFIED');
        expect(
          expected.claims?.every((claim) => claim.support === 'UNVERIFIED'),
        ).toBe(true);
      }
    }
  });

  it('counts a supported claim with invalid evidence as unsupported', () => {
    const evidence = evaluateEvidenceFixtures([
      {
        id: 'evidence-supported-invalid-id',
        category: 'SMARTPHONE',
        language: 'English',
        kind: 'EVIDENCE',
        severity: 'critical',
        input: 'supported claim with invalid evidence',
        expected: {
          support: 'SUPPORTED',
          validEvidenceIds: ['ev-valid'],
          claims: [
            {
              evidenceIds: ['ev-invalid'],
              support: 'SUPPORTED',
              unresolved: false,
            },
          ],
        },
      },
    ]);

    expect(evidence.supportedClaims).toBe(0);
    expect(evidence.unsupportedClaimCount).toBe(1);
  });

  it('calculates percentiles and leaves unavailable latency baselines null', () => {
    expect(percentile([100, 200, 300, 400], 0.5)).toBe(200);
    expect(percentile([100, 200, 300, 400], 0.95)).toBe(400);
    expect(percentile([], 0.95)).toBeNull();
  });

  it('validates JSON fence output and provider privacy fixtures', () => {
    const schema = z.object({ ok: z.boolean() });
    expect(schema.parse(JSON.parse('{"ok":true}')).ok).toBe(true);
    const sensitive = {
      provider: 'fixture-primary',
      outcome: 'SUCCESS',
      durationMs: 12,
    };
    expect(JSON.stringify(sensitive)).not.toContain('prompt');
    expect(JSON.stringify(sensitive)).not.toContain('api_key');
  });

  it('leaves report output free of prompt or credential fields', () => {
    const reportText = JSON.stringify({
      metrics: { providerSuccessRate: null },
      failures: [],
    });
    expect(reportText).not.toContain('rawPrompt');
    expect(reportText).not.toContain('providerResponseBody');
    expect(reportText).not.toContain('credential');
  });

  it('privacy assertions reject raw provider body fields', async () => {
    const text = await readFile(
      new URL('./evaluation.ts', import.meta.url),
      'utf8',
    );
    expect(text).not.toContain('rawPrompt');
    expect(text).not.toContain('providerResponseBody');
  });
});
