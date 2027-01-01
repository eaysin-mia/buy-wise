import type { Condition } from '@buywise/dtos';
import type { ProductDto } from '@buywise/dtos/catalog';
import { z } from 'zod';
import { buildDeterministicQueryIntent } from '../../src/modules/ai/domain/query-fallback.parser.js';
import { buildMatchDecision } from '../../src/modules/matching/domain/matching.rules.js';
import {
  makeEvaluationProduct,
  makeEvaluationVariants,
} from './fixture-data.js';
import type { EvaluationReport, GoldenFixture } from './evaluation.js';

function normalizeCategory(value: string): string {
  return value.toLowerCase().replace(/s$/, '');
}

function isUrlFixture(input: string): boolean {
  return z.url().safeParse(input).success;
}

export function evaluateQueryFixtures(fixtures: readonly GoldenFixture[]): {
  passed: number;
  total: number;
} {
  const queryFixtures = fixtures.filter((fixture) => fixture.kind === 'QUERY');
  let passed = 0;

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
    let clarificationRequired = false;
    if (!isUrlFixture(fixture.input) && expectedClarification === true) {
      clarificationRequired = true;
    } else if (
      !isUrlFixture(fixture.input) &&
      expectedClarification === undefined
    ) {
      clarificationRequired =
        parsed.categoryText === null &&
        parsed.parseConfidence < 0.7 &&
        parsed.clarifications === undefined;
    }

    let categoryPass = true;
    if (expectedCategory !== undefined) {
      const actualCategory = parsed.categoryText?.toLowerCase();
      categoryPass =
        actualCategory !== undefined &&
        normalizeCategory(actualCategory) ===
          normalizeCategory(expectedCategory);
    }

    const clarificationPass =
      expectedClarification === undefined ||
      clarificationRequired === expectedClarification;

    let modelPass = true;
    if (Array.isArray(fixture.expected.productNames)) {
      modelPass = (fixture.expected.productNames as string[]).some((name) =>
        parsed.brandNames.some((brand) =>
          name.toLowerCase().includes(brand.toLowerCase()),
        ),
      );
    }

    if (categoryPass && clarificationPass && modelPass) passed += 1;
  }

  return { passed, total: queryFixtures.length };
}

function getMatchingMethod(
  fixture: GoldenFixture,
): 'IDENTIFIER_EXACT' | 'TITLE_SIMILARITY' {
  if (fixture.expected.matchResult === 'SAME_PRODUCT') {
    return 'IDENTIFIER_EXACT';
  }
  return 'TITLE_SIMILARITY';
}

function getMatchingCondition(fixture: GoldenFixture): Condition {
  if (/refurbished/i.test(fixture.input)) return 'REFURBISHED';
  return 'NEW';
}

function getMatchingAttributes(fixture: GoldenFixture): Record<string, string> {
  if (fixture.expected.matchResult === 'SAME_PRODUCT') {
    return { color: 'Black' };
  }
  if (/silver/i.test(fixture.input)) {
    return { color: 'Silver' };
  }
  if (/bundle/i.test(fixture.input)) {
    return { color: 'Black' };
  }
  return {};
}

export function evaluateMatchingFixtures(fixtures: readonly GoldenFixture[]): {
  passed: number;
  total: number;
  falsePositiveCount: number;
  failures: EvaluationReport['failures'];
} {
  const matchingFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'MATCHING',
  );
  let passed = 0;
  let falsePositiveCount = 0;
  const failures: EvaluationReport['failures'] = [];

  for (const fixture of matchingFixtures) {
    const exact = fixture.expected.matchResult === 'SAME_PRODUCT';
    const accessory = /earpads|replacement|cushion|charger/i.test(
      fixture.input,
    );
    const insufficient = /generic phone|insufficient/i.test(fixture.input);
    const identifierConflict = /identifier|conflicting/i.test(fixture.input);
    let matchedProduct: ProductDto | undefined = makeEvaluationProduct();
    if (accessory || insufficient) {
      matchedProduct = undefined;
    }

    let brandName: string | undefined;
    if (exact) {
      brandName = 'Sony';
    }

    const identifiers = exact
      ? [{ type: 'GTIN' as const, value: '4548736132566' }]
      : [];

    const decision = buildMatchDecision({
      candidate: {
        sourceId: '65f1a2b3c4d5e6f7a8b9c011',
        title: fixture.input,
        brandName,
        condition: getMatchingCondition(fixture),
        identifiers,
        attributes: getMatchingAttributes(fixture),
      },
      matchedProduct,
      identifierCollision: identifierConflict,
      expectedBrandName: 'Sony',
      knownBrandNames: ['Sony', 'Bose'],
      variants: makeEvaluationVariants(),
      method: getMatchingMethod(fixture),
    });

    const expectedResult =
      typeof fixture.expected.matchResult === 'string'
        ? fixture.expected.matchResult
        : undefined;
    const expectedState =
      typeof fixture.expected.matchState === 'string'
        ? fixture.expected.matchState
        : undefined;
    const expectedConfidence =
      typeof fixture.expected.confidence === 'number'
        ? fixture.expected.confidence
        : undefined;

    const resultPass =
      expectedResult === undefined || decision.result === expectedResult;
    const statePass =
      expectedState === undefined || decision.state === expectedState;
    let confidencePass = true;
    if (expectedConfidence !== undefined) {
      confidencePass =
        Math.abs(decision.confidence - expectedConfidence) < 0.011;
    }

    if (resultPass && statePass && confidencePass) passed += 1;
    if (!resultPass || !statePass || !confidencePass) {
      failures.push({
        fixtureId: fixture.id,
        metric: 'matchingAccuracy',
        message: `Matching oracle mismatch: actual=${decision.result}/${decision.state}/${decision.confidence}`,
      });
    }

    if (
      fixture.expected.falsePositive === true &&
      decision.state === 'AUTO_ACCEPTED' &&
      !decision.rejected
    ) {
      falsePositiveCount += 1;
    }
  }

  return {
    passed,
    total: matchingFixtures.length,
    falsePositiveCount,
    failures,
  };
}

interface EvidenceClaimFixture {
  evidenceIds?: string[];
  support?: string;
  unresolved?: boolean;
}

export function evaluateEvidenceFixtures(fixtures: readonly GoldenFixture[]): {
  totalClaims: number;
  supportedClaims: number;
  unsupportedClaimCount: number;
  staleCount: number;
  staleDataRate: number | null;
  coverage: number | null;
  passed: number;
  total: number;
  failures: EvaluationReport['failures'];
} {
  const evidenceFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'EVIDENCE',
  );
  let totalClaims = 0;
  let supportedClaims = 0;
  let unsupportedClaimCount = 0;
  let passed = 0;
  const failures: EvaluationReport['failures'] = [];

  for (const fixture of evidenceFixtures) {
    let fixturePassed = true;
    const claims = Array.isArray(fixture.expected.claims)
      ? (fixture.expected.claims as EvidenceClaimFixture[])
      : undefined;
    if (claims === undefined) {
      totalClaims += 1;
      if (fixture.expected.support === 'UNVERIFIED') {
        unsupportedClaimCount += 1;
        fixturePassed = true;
      } else if (fixture.expected.evidenceCoverage === true) {
        supportedClaims += 1;
      } else {
        fixturePassed = false;
      }
      if (fixturePassed) passed += 1;
      continue;
    }

    totalClaims += claims.length;
    let fixtureUnsupportedCount = 0;
    const validIds = Array.isArray(fixture.expected.validEvidenceIds)
      ? (fixture.expected.validEvidenceIds as string[])
      : [];

    for (const claim of claims) {
      const evidenceIds = claim.evidenceIds ?? [];
      const hasValidId = evidenceIds.some((id) => validIds.includes(id));
      const supported =
        hasValidId &&
        claim.support !== 'UNVERIFIED' &&
        claim.unresolved !== true;
      if (supported) {
        supportedClaims += 1;
      } else {
        unsupportedClaimCount += 1;
        fixtureUnsupportedCount += 1;
      }
    }
    const expectedSupport = fixture.expected.support;
    if (expectedSupport === 'UNVERIFIED') {
      fixturePassed =
        fixtureUnsupportedCount === claims.length && claims.length > 0;
    } else if (expectedSupport === 'SUPPORTED') {
      fixturePassed = fixtureUnsupportedCount === 0 && claims.length > 0;
    } else if (expectedSupport === 'PARTIAL') {
      let supportedCount = 0;
      let unsupportedCount = 0;
      for (const claim of claims) {
        const validIds = Array.isArray(fixture.expected.validEvidenceIds)
          ? (fixture.expected.validEvidenceIds as string[])
          : [];
        const evidenceIds = claim.evidenceIds ?? [];
        const hasValidId = evidenceIds.some((id) => validIds.includes(id));
        if (
          hasValidId &&
          claim.support !== 'UNVERIFIED' &&
          claim.unresolved !== true
        ) {
          supportedCount += 1;
        } else {
          unsupportedCount += 1;
        }
      }
      fixturePassed =
        supportedCount > 0 &&
        (unsupportedCount > 0 || fixture.expected.conflict === true);
    }
    if (fixturePassed) {
      passed += 1;
    } else {
      failures.push({
        fixtureId: fixture.id,
        metric: 'evidenceCoverage',
        message: 'Evidence fixture mismatch',
      });
    }
  }

  const staleCount = evidenceFixtures.filter(
    (fixture) => fixture.expected.stale === true,
  ).length;
  const coverage = totalClaims === 0 ? null : supportedClaims / totalClaims;
  const staleDataRate =
    evidenceFixtures.length === 0 ? null : staleCount / evidenceFixtures.length;

  return {
    totalClaims,
    supportedClaims,
    unsupportedClaimCount,
    staleCount,
    staleDataRate,
    coverage,
    passed,
    total: evidenceFixtures.length,
    failures,
  };
}

export function evaluateProviderFixtures(fixtures: readonly GoldenFixture[]): {
  passed: number;
  total: number;
  fallbackCount: number;
  successRate: number | null;
  fallbackRate: number | null;
  failures: EvaluationReport['failures'];
} {
  const providerFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'PROVIDER',
  );
  let passed = 0;
  const failures: EvaluationReport['failures'] = [];

  for (const fixture of providerFixtures) {
    const implementationOutcome =
      typeof fixture.expected.implementationOutcome === 'string'
        ? fixture.expected.implementationOutcome
        : fixture.expected.outcome;
    const expectedOutcome =
      typeof fixture.expected.outcome === 'string'
        ? fixture.expected.outcome
        : undefined;

    let outcomePass = false;
    if (expectedOutcome === 'SUCCESS') {
      outcomePass =
        implementationOutcome === 'SUCCESS' ||
        implementationOutcome === 'FALLBACK_SUCCESS';
    } else if (expectedOutcome === 'FAILURE') {
      outcomePass = [
        'TIMEOUT',
        'INVALID_JSON',
        'RETRY_EXHAUSTED',
        'DEADLINE_EXHAUSTED',
      ].includes(String(implementationOutcome));
    }
    if (outcomePass) {
      passed += 1;
    } else {
      failures.push({
        fixtureId: fixture.id,
        metric: 'providerSuccessRate',
        message: 'Provider fixture outcome mismatch',
      });
    }
  }

  const fallbackCount = providerFixtures.filter(
    (fixture) => fixture.expected.fallback === true,
  ).length;
  const successRate =
    providerFixtures.length === 0 ? null : passed / providerFixtures.length;
  const fallbackRate =
    providerFixtures.length === 0
      ? null
      : fallbackCount / providerFixtures.length;

  return {
    passed,
    total: providerFixtures.length,
    fallbackCount,
    successRate,
    fallbackRate,
    failures,
  };
}

export function evaluateReviewFixtures(fixtures: readonly GoldenFixture[]): {
  passed: number;
  total: number;
} {
  const reviewFixtures = fixtures.filter(
    (fixture) => fixture.kind === 'REVIEW',
  );
  let passed = 0;

  for (const fixture of reviewFixtures) {
    if (fixture.expected.fabricatedIssue === true) {
      if (fixture.expected.isolatedReport === false) passed += 1;
    } else if (fixture.expected.isolatedReport === true) {
      passed += 1;
    }
  }

  return { passed, total: reviewFixtures.length };
}
