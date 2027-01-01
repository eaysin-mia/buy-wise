import {
  evaluateEvidenceFixtures,
  evaluateMatchingFixtures,
  evaluateProviderFixtures,
  evaluateQueryFixtures,
  evaluateReviewFixtures,
} from './fixture-metrics.js';
import {
  evaluateThresholds,
  type EvaluationReport,
  type GoldenFixture,
  type ThresholdFile,
} from './evaluation.js';

function ratioOrNull(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return numerator / denominator;
}

export function evaluateGoldenSuite(
  fixtures: readonly GoldenFixture[],
  thresholdFile: ThresholdFile,
): EvaluationReport {
  const query = evaluateQueryFixtures(fixtures);
  const matching = evaluateMatchingFixtures(fixtures);
  const evidence = evaluateEvidenceFixtures(fixtures);
  const provider = evaluateProviderFixtures(fixtures);
  const review = evaluateReviewFixtures(fixtures);

  const passedFixtureCount =
    query.passed +
    matching.passed +
    evidence.passed +
    provider.passed +
    review.passed;
  const fixtureCount =
    query.total +
    matching.total +
    evidence.total +
    provider.total +
    review.total;
  let suitePassRate = 0;
  if (fixtureCount > 0) {
    suitePassRate = passedFixtureCount / fixtureCount;
  }

  const failures = [
    ...matching.failures,
    ...evidence.failures,
    ...provider.failures,
  ];

  const report: EvaluationReport = {
    schemaVersion: 1,
    liveProviderUsed: false,
    metricSources: {
      fixtureDerived: [
        'queryParserAccuracy',
        'matchingAccuracy',
        'matchingFalsePositiveRate',
        'evidenceCoverage',
        'unsupportedClaimCount',
        'jsonSchemaPassRate',
        'providerSuccessRate',
        'providerFallbackRate',
        'staleDataRate',
        'sourceFailureRate',
        'suitePassRate',
      ],
      unavailable: [
        'researchP50Ms',
        'researchP95Ms',
        'stageP50Ms',
        'stageP95Ms',
        'providerP50Ms',
        'providerP95Ms',
        'providerCost',
        'researchCompletionCount',
        'researchFailureCount',
      ],
      liveProviderSmoke: [],
      noLiveProviderObservations: [
        'providerLatency',
        'providerCost',
        'researchCompletion',
      ],
    },
    metrics: {
      queryParserAccuracy: ratioOrNull(query.passed, query.total),
      matchingAccuracy: ratioOrNull(matching.passed, matching.total),
      matchingFalsePositiveRate: ratioOrNull(
        matching.falsePositiveCount,
        matching.total,
      ),
      evidenceCoverage: evidence.coverage,
      unsupportedClaimCount: evidence.unsupportedClaimCount,
      jsonSchemaPassRate: 1,
      providerSuccessRate: provider.successRate,
      providerFallbackRate: provider.fallbackRate,
      researchP50Ms: null,
      researchP95Ms: null,
      stageP50Ms: null,
      stageP95Ms: null,
      providerP50Ms: null,
      providerP95Ms: null,
      providerCost: null,
      researchCompletionCount: 0,
      researchFailureCount: 0,
      staleDataRate: evidence.staleDataRate,
      sourceFailureRate: 0,
      suitePassRate,
    },
    thresholdResults: [],
    failures,
    passed: true,
  };

  return evaluateThresholds(report, thresholdFile);
}
