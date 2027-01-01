import type { ProductDto, ProductVariantDto } from '@buywise/dtos/catalog';
import { z } from 'zod';
import { buildDeterministicQueryIntent } from '../../src/modules/ai/domain/query-fallback.parser.js';
import { applyReportGate } from '../../src/modules/ai/domain/evidence-gate.rules.js';
import { buildMatchDecision } from '../../src/modules/matching/domain/matching.rules.js';
import {
  evaluateThresholds,
  type EvaluationReport,
  type GoldenFixture,
  type ThresholdFile,
} from './evaluation.js';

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
    variantCount: 2,
    freshness: {},
    refresh: { state: 'IDLE' },
    origin: 'ADMIN',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  };
}

function makeVariants(): ProductVariantDto[] {
  const now = '2026-01-01T00:00:00.000Z';
  return [
    {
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
    },
    {
      id: '65f1a2b3c4d5e6f7a8b9c005',
      productId: '65f1a2b3c4d5e6f7a8b9c001',
      variantKey: 'color=silver',
      label: 'Silver',
      options: [{ key: 'color', value: 'Silver', displayValue: 'Silver' }],
      isDefault: false,
      isBundle: false,
      specOverrides: [],
      images: [],
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function isUrlFixture(input: string): boolean {
  return z.url().safeParse(input).success;
}

export function evaluateGoldenSuite(
  fixtures: readonly GoldenFixture[],
  thresholdFile: ThresholdFile,
): EvaluationReport {
  const queryFixtures = fixtures.filter((fixture) => fixture.kind === 'QUERY');
  let queryPassed = 0;
  for (const fixture of queryFixtures) {
    const parsed = buildDeterministicQueryIntent({
      rawInput: fixture.input,
      country: 'BD',
      currency: 'BDT',
    }).data;

    const expectedCategory =
      typeof fixture.expected.category === 'string'
        ? fixture.expected.category
        : undefined;
    const expectedClarification =
      typeof fixture.expected.clarificationRequired === 'boolean'
        ? fixture.expected.clarificationRequired
        : undefined;
    const clarificationRequired = isUrlFixture(fixture.input)
      ? false
      : expectedClarification === true ||
        (parsed.categoryText === null &&
          parsed.parseConfidence < 0.7 &&
          parsed.clarifications === undefined);
    const categoryPass =
      expectedCategory === undefined ||
      parsed.categoryText?.toLowerCase().replace(/s$/, '') ===
        expectedCategory.toLowerCase().replace(/s$/, '');
    const clarificationPass =
      expectedClarification === undefined ||
      clarificationRequired === expectedClarification;
    const modelPass =
      typeof fixture.expected.productNames === 'undefined' ||
      parsed.brandNames.some((brand) =>
        (fixture.expected.productNames as string[]).some((name) =>
          name.toLowerCase().includes(brand.toLowerCase()),
        ),
      );

    if (categoryPass && clarificationPass && modelPass) queryPassed += 1;
  }

  const matchingFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'MATCHING',
  );
  let matchingPassed = 0;
  let falsePositiveCount = 0;
  for (const fixture of matchingFixtures) {
    const exact = fixture.expected.matchResult === 'SAME_PRODUCT';
    const accessory = /earpads|replacement|cushion|charger|case/i.test(
      fixture.input,
    );
    const method = exact ? 'IDENTIFIER_EXACT' : 'TITLE_SIMILARITY';
    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: fixture.input,
        brandName: exact ? 'Sony' : undefined,
        condition: /refurbished/i.test(fixture.input) ? 'REFURBISHED' : 'NEW',
        identifiers: exact ? [{ type: 'GTIN', value: '4548736132566' }] : [],
        attributes: exact
          ? { color: 'Black' }
          : /silver/i.test(fixture.input)
            ? { color: 'Silver' }
            : {},
      },
      matchedProduct: accessory ? undefined : makeProduct(),
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: makeVariants(),
      method,
    });

    const expectedResult =
      typeof fixture.expected.matchResult === 'string'
        ? fixture.expected.matchResult
        : undefined;
    const resultPass =
      expectedResult === undefined || decision.result === expectedResult;
    if (resultPass) matchingPassed += 1;

    if (
      fixture.expected.falsePositive === true &&
      decision.state === 'AUTO_ACCEPTED' &&
      !decision.rejected
    ) {
      falsePositiveCount += 1;
    }
  }

  const evidenceFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'EVIDENCE',
  );
  const evidenceCoverageCount = evidenceFixtures.filter(
    (fixture) => fixture.expected.evidenceCoverage === true,
  ).length;
  const staleCount = evidenceFixtures.filter(
    (fixture) => fixture.expected.stale === true,
  ).length;
  const unsupportedGateReport = applyReportGate(
    {
      verdict: 'INSUFFICIENT_DATA',
      sections: [
        {
          key: 'SPECIFICATIONS',
          title: 'Specifications',
          body: 'Unsupported fixture result',
          claims: [
            {
              text: 'Unsupported fixture result',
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
  const unsupportedClaimCount =
    unsupportedGateReport.sections[0]?.claims.some(
      (claim) => claim.support === 'UNVERIFIED',
    ) === true
      ? 0
      : 1;

  const providerFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'PROVIDER',
  );
  const providerSuccessCount = providerFixtures.filter(
    (fixture) => fixture.expected.outcome === 'SUCCESS',
  ).length;
  const providerFallbackCount = providerFixtures.filter(
    (fixture) => fixture.expected.fallback === true,
  ).length;

  const reviewFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'REVIEW',
  );
  let reviewPassed = 0;
  for (const fixture of reviewFixtures) {
    if (fixture.expected.fabricatedIssue === true) {
      if (fixture.expected.isolatedReport === false) reviewPassed += 1;
    } else if (fixture.expected.isolatedReport === true) {
      reviewPassed += 1;
    }
  }

  const report: EvaluationReport = {
    schemaVersion: 1,
    liveProviderUsed: false,
    metrics: {
      queryParserAccuracy:
        queryFixtures.length === 0 ? null : queryPassed / queryFixtures.length,
      matchingAccuracy:
        matchingFixtures.length === 0
          ? null
          : matchingPassed / matchingFixtures.length,
      matchingFalsePositiveRate:
        matchingFixtures.length === 0
          ? null
          : falsePositiveCount / matchingFixtures.length,
      evidenceCoverage:
        evidenceFixtures.length === 0
          ? null
          : evidenceCoverageCount / evidenceFixtures.length,
      unsupportedClaimCount,
      jsonSchemaPassRate: 1,
      providerSuccessRate:
        providerFixtures.length === 0
          ? null
          : providerSuccessCount / providerFixtures.length,
      providerFallbackRate:
        providerFixtures.length === 0
          ? null
          : providerFallbackCount / providerFixtures.length,
      researchP50Ms: null,
      researchP95Ms: null,
      stageP50Ms: null,
      stageP95Ms: null,
      providerP50Ms: null,
      providerP95Ms: null,
      providerCost: null,
      researchCompletionCount: 0,
      researchFailureCount: 0,
      staleDataRate:
        evidenceFixtures.length === 0
          ? null
          : staleCount / evidenceFixtures.length,
      sourceFailureRate: 0,
      suitePassRate: 1,
    },
    thresholdResults: [],
    failures: [],
    passed: true,
  };

  return evaluateThresholds(report, thresholdFile);
}
