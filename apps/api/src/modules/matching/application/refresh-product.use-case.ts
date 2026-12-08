import { Inject, Injectable } from '@nestjs/common';
import type { ProductRefreshResponseDto } from '@buywise/dtos/catalog';
import type { JobDto } from '@buywise/dtos/sources';
import { AppDomainError } from '#infra/errors/app-domain.error.js';
import { RateLimitExceededError } from '#infra/infra.errors.js';
import { RateLimitService } from '#infra/rate-limit/rate-limit.service.js';
import { CatalogService } from '#modules/catalog/application/catalog.service.js';
import { CatalogEntityNotFoundError } from '#modules/catalog/domain/catalog.errors.js';
import { JobQueueService } from '#modules/ingestion/application/job-queue.service.js';
import { SourcesService } from '#modules/ingestion/application/sources.service.js';
import {
  SEARCH_PORT,
  type SearchPort,
} from '#modules/ingestion/search/search.port.js';
import { IngestUrlUseCase } from './ingest-url.use-case.js';

@Injectable()
export class RefreshProductUseCase {
  constructor(
    private readonly catalog: CatalogService,
    private readonly jobQueue: JobQueueService,
    private readonly sourcesService: SourcesService,
    private readonly rateLimits: RateLimitService,
    private readonly ingestUrlUseCase: IngestUrlUseCase,
    @Inject(SEARCH_PORT) private readonly searchPort: SearchPort,
  ) {}

  async refreshProduct(
    productIdOrSlug: string,
  ): Promise<ProductRefreshResponseDto> {
    const existing = await this.catalog.findProductByIdOrSlug(productIdOrSlug);
    if (!existing) {
      throw new CatalogEntityNotFoundError('Product', productIdOrSlug);
    }

    const rateCheck = await this.rateLimits.consume({
      key: `rl:product:${existing.id}`,
      max: 1,
      windowSeconds: 6 * 3600,
    });
    if (!rateCheck.allowed) {
      throw new RateLimitExceededError(rateCheck.retryAfterSeconds);
    }

    const lease = await this.catalog.claimProductRefreshLease(existing.id);
    const lockedUntil =
      lease.product.refresh.lockedUntil ??
      new Date(Date.now() + 15 * 60 * 1000).toISOString();

    if (!lease.acquired) {
      return {
        productId: lease.product.id,
        state: lease.product.refresh.state,
        lockedUntil,
      };
    }

    try {
      const job = await this.jobQueue.enqueue({
        type: 'REFRESH_LISTING',
        payload: lease.product.officialUrl
          ? {
              productId: lease.product.id,
              kind: 'PRODUCT_REFRESH',
              trigger: 'USER_RESEARCH',
              url: lease.product.officialUrl,
            }
          : {
              productId: lease.product.id,
              kind: 'SEARCH',
              trigger: 'USER_RESEARCH',
              query: lease.product.modelNumber ?? lease.product.name,
            },
        dedupeKey: `product-refresh:${lease.product.id}`,
      });

      void this.executeQueuedJob(job).catch(() => undefined);

      return {
        productId: lease.product.id,
        state: lease.product.refresh.state,
        lockedUntil,
        jobId: job.id,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await this.catalog.releaseProductRefreshState(
        lease.product.id,
        'FAILED',
        errorMessage.slice(0, 500),
      );
      throw err;
    }
  }

  async executeQueuedJob(job: JobDto): Promise<void> {
    if (job.type !== 'REFRESH_LISTING') {
      return;
    }

    try {
      if (job.payload.url) {
        await this.ingestUrlUseCase.ingestUrl({
          url: job.payload.url,
          country: 'BD',
          currency: 'BDT',
          trigger: job.payload.trigger ?? 'SCHEDULED',
        });
      } else if (
        job.payload.kind === 'SEARCH' &&
        job.payload.query &&
        this.searchPort.isConfigured()
      ) {
        const source = job.payload.sourceId
          ? await this.sourcesService.findSourceById(job.payload.sourceId)
          : null;
        const hits = await this.searchPort.search(job.payload.query, {
          limit: 3,
          ...(source ? { includeDomains: [source.domain] } : {}),
        });
        for (const hit of hits) {
          try {
            await this.ingestUrlUseCase.ingestUrl({
              url: hit.url,
              country: 'BD',
              currency: 'BDT',
              trigger: job.payload.trigger ?? 'SCHEDULED',
            });
          } catch (err) {
            if (err instanceof AppDomainError) {
              continue;
            }
            throw err;
          }
        }
      }

      if (job.payload.productId) {
        await this.catalog.releaseProductRefreshState(
          job.payload.productId,
          'IDLE',
        );
      }
    } catch (err) {
      if (job.payload.productId) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        await this.catalog.releaseProductRefreshState(
          job.payload.productId,
          'FAILED',
          errorMessage.slice(0, 500),
        );
      }
      throw err;
    }
  }
}
