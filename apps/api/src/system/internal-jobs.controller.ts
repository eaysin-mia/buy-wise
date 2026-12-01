import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Public } from '#infra/auth/auth.decorators.js';
import { InternalSecretGuard } from '#infra/auth/internal-secret.guard.js';
import { SkipRateLimit } from '#infra/rate-limit/rate-limit.decorators.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { ListingsService } from '#modules/listings/application/listings.service.js';
import { RefreshProductUseCase } from '#modules/matching/application/refresh-product.use-case.js';

const TICK_BUDGET_MS = 35_000;

@Controller('internal/jobs')
@Public()
@SkipRateLimit()
@UseGuards(InternalSecretGuard)
export class InternalJobsController {
  constructor(
    private readonly listingsService: ListingsService,
    private readonly refreshProductUseCase: RefreshProductUseCase,
    private readonly jobs: JobQueueService,
  ) {}

  @Post('tick')
  @HttpCode(HttpStatus.OK)
  async runTick(): Promise<{
    reclaimed: number;
    processed: number;
    failed: number;
  }> {
    const startMs = Date.now();
    const reclaimed = await this.jobs.reclaimExpired(startMs);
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

    return { reclaimed, processed, failed };
  }

  @Post('daily')
  @HttpCode(HttpStatus.OK)
  runDaily(): Promise<{ variantsProcessed: number }> {
    return this.listingsService.runDailyPriceRollup();
  }
}
