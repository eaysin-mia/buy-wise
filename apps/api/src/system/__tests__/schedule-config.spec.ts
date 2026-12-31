import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

interface ScheduleEntry {
  schedule: string;
  timezone: string;
  path: string;
  requestMethod: string;
}

describe('Vercel scheduled internal jobs', () => {
  it('configures tick and daily static schedules', async () => {
    const configUrl = new URL('../../../../../vercel.json', import.meta.url);
    const config = JSON.parse(await readFile(configUrl, 'utf8')) as {
      crons?: unknown[];
      schedules: Record<string, ScheduleEntry>;
    };

    expect(config.crons).toBeUndefined();
    expect(config.schedules['buywise-tick']).toEqual({
      schedule: '*/15 * * * *',
      timezone: 'UTC',
      path: '/internal/jobs/tick',
      requestMethod: 'POST',
    });
    expect(config.schedules['buywise-daily']).toEqual({
      schedule: '0 3 * * *',
      timezone: 'UTC',
      path: '/internal/jobs/daily',
      requestMethod: 'POST',
    });
  });
});
