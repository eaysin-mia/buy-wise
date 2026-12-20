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
    const reclaimed = await this.jobs.reclaimExpired(startMs);
    const reapedSessions =
      await this.researchService.reapStaleSessions(startMs);
    let processed = 0;
    let failed = 0;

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

    return { reclaimed, reapedSessions, processed, failed };
  }

  @Post('daily')
  @HttpCode(HttpStatus.OK)
  async runDaily(): Promise<DailyPriceRollupResultDto> {
    const storage = await this.adminStorage.getStorageStats();
    if (storage.limitReached) {
      this.logger.warn(
        `Atlas M0 storage ceiling reached (${storage.totalBytes}/${storage.limitBytes} bytes); skipping daily rollup/ingestion`,
      );
      return { variantsProcessed: 0 };
    }
    return this.listingsService.runDailyPriceRollup();
  }
}
