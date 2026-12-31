import {
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type {
  DailyPriceRollupResultDto,
  InternalTickResultDto,
} from '@buywise/dtos/sources';
import { Public } from '#infra/auth/auth.decorators.js';
import { InternalSecretGuard } from '#infra/auth/internal-secret.guard.js';
import { getRequestId } from '#infra/http/request-id.middleware.js';
import { SkipRateLimit } from '#infra/rate-limit/rate-limit.decorators.js';
import { AdminStorageService } from '#modules/admin/application/admin-storage.service.js';
import { AlertsService } from '#modules/alerts/application/alerts.service.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { RefreshProductUseCase } from '#modules/matching/application/refresh-product.use-case.js';
import { ResearchOrchestratorService } from '#modules/research/application/research-orchestrator.service.js';
import { ResearchService } from '#modules/research/application/research.service.js';

const TICK_BUDGET_MS = 35_000;

@Controller('internal/jobs')
@Public()
@SkipRateLimit()
@UseGuards(InternalSecretGuard)
export class InternalJobsController {
  private readonly logger = new Logger(InternalJobsController.name);

  constructor(
    private readonly listingsService: ListingsService,
    private readonly refreshProductUseCase: RefreshProductUseCase,
    private readonly researchService: ResearchService,
    private readonly researchOrchestrator: ResearchOrchestratorService,
    private readonly alertsService: AlertsService,
    private readonly adminStorage: AdminStorageService,
    private readonly jobs: JobQueueService,
  ) {}

  @Post('tick')
  @HttpCode(HttpStatus.OK)
  async runTick(@Req() request?: Request): Promise<InternalTickResultDto> {
    const requestId = request ? getRequestId(request) : undefined;
    const startMs = Date.now();
    this.logger.log({
      event: 'scheduled_job_started',
      job: 'tick',
      requestId,
    });
    const reclaimed = await this.jobs.reclaimExpired(startMs);
    const reapedSessions =
      await this.researchService.reapStaleSessions(startMs);
    let processed = 0;
    let failed = 0;
    let skipped = 0;

    while (Date.now() - startMs < TICK_BUDGET_MS) {
      const job = await this.jobs.claimNextDue({
        workerId: `tick-${process.pid}`,
        leaseMs: 35_000,
      });
      if (!job) {
        break;
      }

      try {
        if (job.type === 'ROLLUP_PRICES') {
          await this.listingsService.runDailyPriceRollup();
        } else if (job.type === 'REFRESH_LISTING') {
          await this.refreshProductUseCase.executeQueuedJob(job);
        } else if (job.type === 'RESEARCH_STAGE') {
          await this.researchOrchestrator.executeQueuedJob(job, requestId);
        } else if (job.type === 'EVALUATE_ALERTS') {
          await this.alertsService.executeQueuedJob(job);
        } else {
          skipped += 1;
        }
        await this.jobs.complete(job.id);
        processed += 1;
      } catch (err) {
        await this.jobs.failWithBackoff({
          jobId: job.id,
          errorMessage: err instanceof Error ? err.message : String(err),
          attempts: job.attempts,
          maxAttempts: job.maxAttempts,
        });
        failed += 1;
      }
    }

    const durationMs = Date.now() - startMs;
    const outcome: InternalTickResultDto['outcome'] =
      processed === 0 && failed === 0
        ? 'NO_WORK'
        : processed > 0 && failed > 0
          ? 'PARTIAL'
          : failed > 0
            ? 'FAILURE'
            : 'SUCCESS';
    const result = {
      reclaimed,
      reapedSessions,
      processed,
      failed,
      durationMs,
      outcome,
      retryCount: failed,
      skipped,
      ...(requestId ? { requestId } : {}),
    };
    this.logger.log({
      event: 'scheduled_job_finished',
      job: 'tick',
      requestId,
      durationMs,
      outcome,
      reclaimed,
      reapedSessions,
      processed,
      failed,
      retryCount: failed,
      skipped,
    });
    return result;
  }

  @Post('daily')
  @HttpCode(HttpStatus.OK)
  async runDaily(@Req() request?: Request): Promise<DailyPriceRollupResultDto> {
    const requestId = request ? getRequestId(request) : undefined;
    const startMs = Date.now();
    this.logger.log({
      event: 'scheduled_job_started',
      job: 'daily',
      requestId,
    });
    const storage = await this.adminStorage.getStorageStats();
    if (storage.limitReached) {
      const durationMs = Date.now() - startMs;
      this.logger.warn(
        {
          event: 'scheduled_job_finished',
          job: 'daily',
          requestId,
          durationMs,
          outcome: 'SKIPPED',
          variantsProcessed: 0,
          retryCount: 0,
          skipped: 1,
        },
        'Atlas M0 storage ceiling reached; skipping daily rollup',
      );
      return {
        variantsProcessed: 0,
        durationMs,
        outcome: 'SKIPPED',
        retryCount: 0,
        skipped: 1,
        ...(requestId ? { requestId } : {}),
      };
    }
    const rollup = await this.listingsService.runDailyPriceRollup();
    const durationMs = Date.now() - startMs;
    this.logger.log({
      event: 'scheduled_job_finished',
      job: 'daily',
      requestId,
      durationMs,
      outcome: 'SUCCESS',
      variantsProcessed: rollup.variantsProcessed,
      retryCount: 0,
      skipped: 0,
    });
    return {
      ...rollup,
      durationMs,
      outcome: 'SUCCESS',
      retryCount: 0,
      skipped: 0,
      ...(requestId ? { requestId } : {}),
    };
  }
}
