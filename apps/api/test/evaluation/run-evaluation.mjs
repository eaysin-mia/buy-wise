import { readFile } from 'node:fs/promises';

const reportUrl = new URL('../../.evaluation/ai-quality-report.json', import.meta.url);

let report;
try {
  report = JSON.parse(await readFile(reportUrl, 'utf8'));
} catch {
  console.error('AI quality report not found. Run pnpm --dir apps/api eval:ai first.');
  process.exitCode = 1;
}

if (report) {
  console.log('BuyWise AI Quality Evaluation');
  console.log(`Live provider used: ${report.liveProviderUsed}`);
  for (const [name, value] of Object.entries(report.metrics)) {
    console.log(`${name}: ${value === null ? 'unavailable' : String(value)}`);
  }
  for (const failure of report.thresholdResults.filter(
    (result) => !result.passed,
  )) {
    console.log(`Threshold failure: ${failure.name}`);
  }
  for (const failure of report.failures ?? []) {
    console.log(
      `Fixture failure: ${failure.fixtureId ?? 'quality-gate'} — ${failure.metric}`,
    );
  }
  console.log(`Result: ${report.passed ? 'PASS' : 'FAIL'}`);
  console.log('Report: apps/api/.evaluation/ai-quality-report.json');
  process.exitCode = report.passed ? 0 : 1;
}
