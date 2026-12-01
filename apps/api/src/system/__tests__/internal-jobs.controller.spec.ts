import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { ListingsDomain } from '#modules/listings/domain/listings.domain.js';
import { InternalJobsController } from '../internal-jobs.controller.js';

describe('InternalJobsController', () => {
  it('delegates POST /internal/jobs/daily to ListingsDomain.runDailyPriceRollup', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 4 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [InternalJobsController],
      providers: [
        { provide: ListingsDomain, useValue: { runDailyPriceRollup } },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runDaily();
    expect(res).toEqual({ variantsProcessed: 4 });
    expect(runDailyPriceRollup).toHaveBeenCalledTimes(1);
  });
});
