import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { JobRepository } from '#modules/ingestion/repositories/job/job.repository.js';
import { ListingsDomain } from '#modules/listings/domain/listings.domain.js';
import { MatchingDomain } from '#modules/matching/domain/matching.domain.js';
import { InternalJobsController } from '../internal-jobs.controller.js';

describe('InternalJobsController', () => {
  it('delegates POST /internal/jobs/daily to ListingsDomain.runDailyPriceRollup', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 4 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [InternalJobsController],
      providers: [
        { provide: ListingsDomain, useValue: { runDailyPriceRollup } },
        { provide: MatchingDomain, useValue: { executeQueuedJob: vi.fn() } },
        { provide: JobRepository, useValue: {} },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runDaily();
    expect(res).toEqual({ variantsProcessed: 4 });
    expect(runDailyPriceRollup).toHaveBeenCalledTimes(1);
  });

  it('reclaims expired leases and processes due jobs on POST /internal/jobs/tick', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 2 }));
    const reclaimExpired = vi.fn(async () => 1);
    const claimNextDue = vi
      .fn()
      .mockResolvedValueOnce({
        id: '65f1a2b3c4d5e6f7a8b9c010',
        type: 'ROLLUP_PRICES',
        payload: {},
        status: 'RUNNING',
        isLive: true,
        runAt: '2026-12-01T00:00:00.000Z',
        attempts: 1,
        maxAttempts: 5,
        createdAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-01T00:00:00.000Z',
        expiresAt: '2026-12-31T00:00:00.000Z',
      })
      .mockResolvedValueOnce(null);
    const complete = vi.fn(async () => null);

    const moduleRef = await Test.createTestingModule({
      controllers: [InternalJobsController],
      providers: [
        { provide: ListingsDomain, useValue: { runDailyPriceRollup } },
        { provide: MatchingDomain, useValue: { executeQueuedJob: vi.fn() } },
        {
          provide: JobRepository,
          useValue: { reclaimExpired, claimNextDue, complete },
        },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runTick();
    expect(res).toEqual({ reclaimed: 1, processed: 1, failed: 0 });
    expect(complete).toHaveBeenCalledWith('65f1a2b3c4d5e6f7a8b9c010');
  });
});
