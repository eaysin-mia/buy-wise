import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { AdminStorageService } from '#modules/admin/application/admin-storage.service.js';
import { AlertsService } from '#modules/alerts/application/alerts.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { RefreshProductUseCase } from '#modules/matching/application/refresh-product.use-case.js';
import { ResearchOrchestratorService } from '#modules/research/application/research-orchestrator.service.js';
import { ResearchService } from '#modules/research/application/research.service.js';
import { InternalJobsController } from '../internal-jobs.controller.js';

describe('InternalJobsController', () => {
  it('delegates POST /internal/jobs/daily to ListingsService.runDailyPriceRollup', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 4 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [InternalJobsController],
      providers: [
        { provide: ListingsService, useValue: { runDailyPriceRollup } },
        {
          provide: RefreshProductUseCase,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: ResearchService,
          useValue: { reapStaleSessions: vi.fn(async () => 0) },
        },
        {
          provide: ResearchOrchestratorService,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: AlertsService,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: AdminStorageService,
          useValue: {
            getStorageStats: vi.fn(async () => ({
              dataSizeBytes: 1000,
              indexSizeBytes: 500,
              totalBytes: 1500,
              limitBytes: 400 * 1024 * 1024,
              usagePercent: 0,
              limitReached: false,
            })),
          },
        },
        { provide: JobQueueService, useValue: {} },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runDaily();
    expect(res).toEqual({ variantsProcessed: 4 });
    expect(runDailyPriceRollup).toHaveBeenCalledTimes(1);
  });

  it('halts daily rollup when Atlas M0 400 MB storage ceiling is reached', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 4 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [InternalJobsController],
      providers: [
        { provide: ListingsService, useValue: { runDailyPriceRollup } },
        {
          provide: RefreshProductUseCase,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: ResearchService,
          useValue: { reapStaleSessions: vi.fn(async () => 0) },
        },
        {
          provide: ResearchOrchestratorService,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: AlertsService,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: AdminStorageService,
          useValue: {
            getStorageStats: vi.fn(async () => ({
              dataSizeBytes: 360 * 1024 * 1024,
              indexSizeBytes: 40 * 1024 * 1024,
              totalBytes: 400 * 1024 * 1024,
              limitBytes: 400 * 1024 * 1024,
              usagePercent: 100,
              limitReached: true,
            })),
          },
        },
        { provide: JobQueueService, useValue: {} },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runDaily();
    expect(res).toEqual({ variantsProcessed: 0 });
    expect(runDailyPriceRollup).not.toHaveBeenCalled();
  });

  it('reclaims expired leases, reaps stale research sessions, and processes ROLLUP_PRICES & RESEARCH_STAGE on POST /internal/jobs/tick', async () => {
    const runDailyPriceRollup = vi.fn(async () => ({ variantsProcessed: 2 }));
    const executeResearchJob = vi.fn(async () => undefined);
    const reclaimExpired = vi.fn(async () => 1);
    const reapStaleSessions = vi.fn(async () => 2);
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
      .mockResolvedValueOnce({
        id: '65f1a2b3c4d5e6f7a8b9c011',
        type: 'RESEARCH_STAGE',
        payload: { researchSessionId: '65f1a2b3c4d5e6f7a8b9c099' },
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
        { provide: ListingsService, useValue: { runDailyPriceRollup } },
        {
          provide: RefreshProductUseCase,
          useValue: { executeQueuedJob: vi.fn() },
        },
        { provide: ResearchService, useValue: { reapStaleSessions } },
        {
          provide: ResearchOrchestratorService,
          useValue: { executeQueuedJob: executeResearchJob },
        },
        {
          provide: AlertsService,
          useValue: { executeQueuedJob: vi.fn() },
        },
        {
          provide: AdminStorageService,
          useValue: {
            getStorageStats: vi.fn(async () => ({ limitReached: false })),
          },
        },
        {
          provide: JobQueueService,
          useValue: { reclaimExpired, claimNextDue, complete },
        },
        { provide: ConfigService, useValue: new ConfigService({}) },
      ],
    }).compile();

    const controller = moduleRef.get(InternalJobsController);
    const res = await controller.runTick();
    expect(res).toEqual({
      reclaimed: 1,
      reapedSessions: 2,
      processed: 2,
      failed: 0,
    });
    expect(reapStaleSessions).toHaveBeenCalledTimes(1);
    expect(executeResearchJob).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith('65f1a2b3c4d5e6f7a8b9c010');
    expect(complete).toHaveBeenCalledWith('65f1a2b3c4d5e6f7a8b9c011');
  });
});
