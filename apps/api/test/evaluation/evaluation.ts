import { readFile } from 'node:fs/promises';
import { z } from 'zod';

export const FixtureSeveritySchema = z.enum([
  'critical',
  'blocking',
  'advisory',
]);
export const FixtureKindSchema = z.enum([
  'QUERY',
  'MATCHING',
  'EVIDENCE',
  'REVIEW',
  'PROVIDER',
]);
export const FixtureCategorySchema = z.enum([
  'SMARTPHONE',
  'LAPTOP',
  'HEADPHONES',
]);
export const FixtureLanguageSchema = z.enum(['English', 'Bangla', 'Banglish']);

export const GoldenFixtureSchema = z.object({
  id: z.string().min(1).max(160),
  category: FixtureCategorySchema,
  language: FixtureLanguageSchema,
  kind: FixtureKindSchema,
  severity: FixtureSeveritySchema,
  input: z.string().min(1).max(2000),
  expected: z.record(z.string(), z.unknown()),
});

export const GoldenFixtureFileSchema = z.object({
  schemaVersion: z.literal(1),
  fixtures: z.array(GoldenFixtureSchema).min(1),
});

export type GoldenFixture = z.infer<typeof GoldenFixtureSchema>;

export const EvidenceClaimSupportSchema = z.enum([
  'SUPPORTED',
  'PARTIAL',
  'UNVERIFIED',
]);

export const EvidenceClaimFixtureSchema = z.object({
  evidenceIds: z.array(z.string().min(1)).default([]),
  support: EvidenceClaimSupportSchema.optional(),
  unresolved: z.boolean().optional(),
});

export const EvidenceFixtureExpectedSchema = z.object({
  support: EvidenceClaimSupportSchema.optional(),
  evidenceCoverage: z.boolean().optional(),
  stale: z.boolean().optional(),
  conflict: z.boolean().optional(),
  validEvidenceIds: z.array(z.string().min(1)).default([]),
  claims: z.array(EvidenceClaimFixtureSchema).optional(),
});

export type EvidenceClaimFixture = z.infer<typeof EvidenceClaimFixtureSchema>;
export type EvidenceFixtureExpected = z.infer<
  typeof EvidenceFixtureExpectedSchema
>;

const ThresholdRuleSchema = z.object({
  minimum: z.number().min(0).max(1).optional(),
  maximum: z.number().min(0).max(1).optional(),
  blocking: z.boolean().optional(),
});

export const ThresholdFileSchema = z.object({
  schemaVersion: z.literal(1),
  thresholds: z.record(z.string(), ThresholdRuleSchema),
});

export type ThresholdFile = z.infer<typeof ThresholdFileSchema>;

export const EvaluationReportSchema = z.object({
  schemaVersion: z.literal(1),
  liveProviderUsed: z.boolean(),
  metricSources: z
    .object({
      fixtureDerived: z.array(z.string()).default([]),
      unavailable: z.array(z.string()).default([]),
      liveProviderSmoke: z.array(z.string()).default([]),
      noLiveProviderObservations: z.array(z.string()).default([]),
    })
    .optional(),
  metrics: z.object({
    queryParserAccuracy: z.number().min(0).max(1).nullable(),
    matchingAccuracy: z.number().min(0).max(1).nullable(),
    matchingFalsePositiveRate: z.number().min(0).max(1).nullable(),
    evidenceCoverage: z.number().min(0).max(1).nullable(),
    unsupportedClaimCount: z.number().int().min(0),
    jsonSchemaPassRate: z.number().min(0).max(1).nullable(),
    providerSuccessRate: z.number().min(0).max(1).nullable(),
    providerFallbackRate: z.number().min(0).max(1).nullable(),
    researchP50Ms: z.number().int().min(0).nullable(),
    researchP95Ms: z.number().int().min(0).nullable(),
    stageP50Ms: z.number().int().min(0).nullable(),
    stageP95Ms: z.number().int().min(0).nullable(),
    providerP50Ms: z.number().int().min(0).nullable(),
    providerP95Ms: z.number().int().min(0).nullable(),
    providerCost: z.number().min(0).nullable().optional(),
    researchCompletionCount: z.number().int().min(0),
    researchFailureCount: z.number().int().min(0),
    staleDataRate: z.number().min(0).max(1).nullable(),
    sourceFailureRate: z.number().min(0).max(1).nullable(),
    suitePassRate: z.number().min(0).max(1),
  }),
  thresholdResults: z.array(
    z.object({
      name: z.string(),
      passed: z.boolean(),
      blocking: z.boolean(),
      observed: z.number().nullable(),
      minimum: z.number().nullable(),
      maximum: z.number().nullable(),
    }),
  ),
  failures: z.array(
    z.object({
      fixtureId: z.string().optional(),
      metric: z.string(),
      message: z.string(),
    }),
  ),
  passed: z.boolean(),
});

export type EvaluationReport = z.infer<typeof EvaluationReportSchema>;

export function percentile(
  values: readonly number[],
  percentileValue: number,
): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil(percentileValue * sorted.length) - 1;
  return sorted[Math.max(0, index)] ?? null;
}

export async function loadGoldenFixtures(
  path: URL | string,
): Promise<GoldenFixture[]> {
  const text =
    typeof path === 'string'
      ? await readFile(path, 'utf8')
      : await readFile(path, 'utf8');
  const parsed = GoldenFixtureFileSchema.parse(JSON.parse(text));
  for (const fixture of parsed.fixtures) {
    if (fixture.kind === 'EVIDENCE') {
      try {
        EvidenceFixtureExpectedSchema.parse(fixture.expected);
      } catch {
        throw new Error(`Malformed evidence fixture: ${fixture.id}`);
      }
    }
  }
  return parsed.fixtures;
}

export async function loadThresholdFile(
  path: URL | string,
): Promise<ThresholdFile> {
  const text =
    typeof path === 'string'
      ? await readFile(path, 'utf8')
      : await readFile(path, 'utf8');
  return ThresholdFileSchema.parse(JSON.parse(text));
}

export function evaluateThresholds(
  report: EvaluationReport,
  thresholdFile: ThresholdFile,
): EvaluationReport {
  const thresholdResults: EvaluationReport['thresholdResults'] = [];
  const failures: EvaluationReport['failures'] = [...report.failures];

  for (const [name, rule] of Object.entries(thresholdFile.thresholds)) {
    const metric = report.metrics[name as keyof EvaluationReport['metrics']];
    const observed = typeof metric === 'number' ? metric : null;
    const minimum = rule.minimum ?? null;
    const maximum = rule.maximum ?? null;
    const passed =
      observed === null
        ? rule.blocking !== true
        : (minimum === null || observed >= minimum) &&
          (maximum === null || observed <= maximum);

    thresholdResults.push({
      name,
      passed,
      blocking: rule.blocking ?? false,
      observed,
      minimum,
      maximum,
    });
    if (!passed) {
      failures.push({
        metric: name,
        message: 'Configured threshold was not met',
      });
    }
  }

  const blockingFailure = thresholdResults.some(
    (result) => result.blocking && !result.passed,
  );
  const passed = !blockingFailure;
  return {
    ...report,
    thresholdResults,
    failures,
    passed,
  };
}
