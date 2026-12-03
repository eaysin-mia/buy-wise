import { Injectable } from '@nestjs/common';
import type { RunKind, RunStatus, RunTrigger } from '@buywise/dtos';
import type {
  CreateSourceDto,
  IngestionErrorDto,
  IngestionRunCountsDto,
  IngestionRunDto,
  IngestionRunQueryDto,
  IngestionRunTargetDto,
  PaginatedIngestionRunsDto,
  PaginatedPublicSourcesDto,
  PaginatedSourcesDto,
  SourceDto,
  SourceQueryDto,
  TriggerSourceRunDto,
  TriggerSourceRunResponseDto,
  UpdateSourceDto,
} from '@buywise/dtos/sources';
import type { TransactionContext } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import {
  InvalidSourceOperationError,
  SourceKeyConflictError,
  SourceNotFoundError,
} from '../domain/ingestion.errors.js';
import { extractPriceFromText } from '../domain/price-snippet.parser.js';
import {
  classifyDiscoveredSource,
  DEGRADED_FAILURE_THRESHOLD,
  getTrustedRetailerDomainsForCountry,
  hostnameMatchesDomain,
} from '../domain/source.rules.js';
import { IngestionRunRepository } from '../repositories/ingestion-run/ingestion-run.repository.js';
import { SourceRepository } from '../repositories/source/source.repository.js';
import { JobQueueService } from './job-queue.service.js';

@Injectable()
export class SourcesService {
  constructor(
    private readonly sources: SourceRepository,
    private readonly runs: IngestionRunRepository,
    private readonly jobs: JobQueueService,
    private readonly auditLog: AdminAuditLogService,
  ) {}

  async listPublicSources(
    query: SourceQueryDto,
  ): Promise<PaginatedPublicSourcesDto> {
    const sanitizedQuery: SourceQueryDto =
      query.status === 'DISABLED' ? { ...query, status: undefined } : query;
    const page = await this.sources.list(sanitizedQuery, {
      excludeDisabled: true,
    });
    return {
      items: page.items.map((src) => ({
        id: src.id,
        key: src.key,
        name: src.name,
        type: src.type,
        domain: src.domain,
        baseUrl: src.baseUrl,
        countries: src.countries,
        capabilities: src.capabilities,
        status: src.status,
      })),
      nextCursor: page.nextCursor,
    };
  }

  async listSources(query: SourceQueryDto): Promise<PaginatedSourcesDto> {
    return this.sources.list(query);
  }

  async findSourceById(
    id: string,
    tx?: TransactionContext,
  ): Promise<SourceDto | null> {
    return this.sources.findById(id, tx);
  }

  findSourcesByIds(ids: readonly string[]): Promise<SourceDto[]> {
    return this.sources.findByIds(ids);
  }

  async findActiveByHostname(hostname: string): Promise<SourceDto | null> {
    return this.sources.findActiveByHostname(hostname);
  }

  getTrustedRetailerDomains(country: string): readonly string[] {
    return getTrustedRetailerDomainsForCountry(country);
  }

  extractPriceFromSnippet(
    text: string,
    preferredCurrency = 'BDT',
  ): { readonly amountMinor: number; readonly currency: string } | null {
    return extractPriceFromText(text, preferredCurrency);
  }

  async ensureDiscoveredSource(input: {
    readonly hostname: string;
    readonly baseUrl: string;
  }): Promise<SourceDto> {
    const existingByHost = await this.sources.findActiveByHostname(
      input.hostname,
    );
    if (existingByHost) {
      return existingByHost;
    }

    const classified = classifyDiscoveredSource(input.hostname);
    const existingByKey = await this.sources.findByKey(classified.key);
    if (existingByKey) {
      return existingByKey;
    }

    try {
      return await this.sources.create({
        key: classified.key,
        name: classified.name,
        type: classified.type,
        domain: classified.domain,
        baseUrl: input.baseUrl,
        countries: ['BD', 'US'],
        ingestion: 'OFFICIAL_API',
        adapterKey: 'tavily',
        capabilities: ['SEARCH', 'REVIEWS', 'AVAILABILITY'],
        status: 'ACTIVE',
        policy: {
          respectsRobotsTxt: false,
          rateLimitPerMinute: 60,
          storeFullText: false,
          maxExcerptChars: 500,
          imageRights: 'LINK_ONLY',
        },
        trust: {
          SPECIFICATION: 0.75,
          PRICE: classified.type === 'PRICE_AGGREGATOR' ? 0.55 : 0.7,
          REVIEW_THEME: 0.75,
        },
        affiliate: {
          enabled: false,
        },
        monetization: classified.monetization,
      });
    } catch (err) {
      if (err instanceof SourceKeyConflictError) {
        const concurrent = await this.sources.findByKey(classified.key);
        if (concurrent) {
          return concurrent;
        }
      }
      throw err;
    }
  }

  async ensureWebDiscoverySource(): Promise<SourceDto> {
    const key = 'web-discovery-general';
    const existing = await this.sources.findByKey(key);
    if (existing) {
      return existing;
    }

    try {
      return await this.sources.create({
        key,
        name: 'Verified Web Source',
        type: 'PROFESSIONAL_REVIEW',
        domain: 'buywise.local',
        baseUrl: 'https://buywise.local',
        countries: ['BD', 'US'],
        ingestion: 'OFFICIAL_API',
        adapterKey: 'tavily',
        capabilities: ['SEARCH', 'REVIEWS', 'AVAILABILITY'],
        status: 'ACTIVE',
        policy: {
          respectsRobotsTxt: false,
          rateLimitPerMinute: 60,
          storeFullText: false,
          maxExcerptChars: 500,
          imageRights: 'LINK_ONLY',
        },
        trust: {
          SPECIFICATION: 0.75,
          PRICE: 0.7,
          REVIEW_THEME: 0.75,
        },
        affiliate: {
          enabled: false,
        },
        monetization: 'UNKNOWN',
      });
    } catch (err) {
      if (err instanceof SourceKeyConflictError) {
        const concurrent = await this.sources.findByKey(key);
        if (concurrent) {
          return concurrent;
        }
      }
      throw err;
    }
  }

  async getSourceById(id: string, tx?: TransactionContext): Promise<SourceDto> {
    const source = await this.sources.findById(id, tx);
    if (!source) {
      throw new SourceNotFoundError(id);
    }
    return source;
  }

  async createSource(
    dto: CreateSourceDto,
    actorUserId?: string,
  ): Promise<SourceDto> {
    const created = await this.sources.create(dto);
    if (actorUserId) {
      await this.auditLog.record({
        actorUserId,
        action: 'SOURCE_CREATE',
        targetType: 'SOURCE',
        targetId: created.id,
        summary: `Created source "${created.key}"`,
        after: { key: created.key, status: created.status },
      });
    }
    return created;
  }

  async updateSource(
    id: string,
    dto: UpdateSourceDto,
    actorUserId?: string,
  ): Promise<SourceDto> {
    const before = await this.getSourceById(id);
    const updated = await this.sources.updateById(id, dto);
    if (!updated) {
      throw new SourceNotFoundError(id);
    }
    if (actorUserId) {
      await this.auditLog.record({
        actorUserId,
        action: 'SOURCE_UPDATE',
        targetType: 'SOURCE',
        targetId: updated.id,
        summary: `Updated source "${updated.key}"`,
        before: { status: before.status, domain: before.domain },
        after: { status: updated.status, domain: updated.domain },
      });
    }
    return updated;
  }

  async disableSource(id: string, actorUserId?: string): Promise<SourceDto> {
    const before = await this.getSourceById(id);
    const updated = await this.sources.updateById(id, { status: 'DISABLED' });
    if (!updated) {
      throw new SourceNotFoundError(id);
    }
    if (actorUserId) {
      await this.auditLog.record({
        actorUserId,
        action: 'SOURCE_DISABLE',
        targetType: 'SOURCE',
        targetId: updated.id,
        summary: `Disabled source "${updated.key}"`,
        before: { status: before.status },
        after: { status: updated.status },
      });
    }
    return updated;
  }

  async triggerManualRun(
    id: string,
    dto: TriggerSourceRunDto,
  ): Promise<TriggerSourceRunResponseDto> {
    const source = await this.getSourceById(id);
    if (source.status === 'DISABLED') {
      throw new InvalidSourceOperationError(
        `Cannot enqueue manual run for disabled source "${source.key}"`,
      );
    }

    if (dto.url) {
      let parsed: URL;
      try {
        parsed = new URL(dto.url);
      } catch {
        throw new InvalidSourceOperationError(
          `Invalid manual run URL "${dto.url}"`,
        );
      }
      if (!hostnameMatchesDomain(parsed.hostname, source.domain)) {
        throw new InvalidSourceOperationError(
          `URL hostname "${parsed.hostname}" does not match source domain "${source.domain}"`,
        );
      }
    }

    const dedupeKey = `manual-source:${source.id}:${dto.kind}:${dto.listingId ?? dto.productId ?? dto.url ?? dto.query ?? 'all'}`;
    const job = await this.jobs.enqueue({
      type: 'REFRESH_LISTING',
      payload: {
        sourceId: source.id,
        kind: dto.kind,
        trigger: 'MANUAL',
        ...(dto.productId ? { productId: dto.productId } : {}),
        ...(dto.listingId ? { listingId: dto.listingId } : {}),
        ...(dto.url ? { url: dto.url } : {}),
        ...(dto.query ? { query: dto.query } : {}),
      },
      dedupeKey,
    });

    return {
      jobId: job.id,
      sourceId: source.id,
      status: job.status,
    };
  }

  async recordRun(input: {
    sourceId: string;
    kind: RunKind;
    trigger: RunTrigger;
    target?: IngestionRunTargetDto;
    status: RunStatus;
    counts?: Partial<IngestionRunCountsDto>;
    errors?: IngestionErrorDto[];
    durationMs?: number;
    startedAtIso?: string;
    finishedAtIso?: string;
  }): Promise<IngestionRunDto> {
    return this.runs.create({
      sourceId: input.sourceId,
      kind: input.kind,
      trigger: input.trigger,
      target: input.target,
      status: input.status,
      counts: input.counts,
      errors: input.errors,
      durationMs: input.durationMs,
      ...(input.startedAtIso
        ? { startedAt: new Date(input.startedAtIso) }
        : {}),
      ...(input.finishedAtIso
        ? { finishedAt: new Date(input.finishedAtIso) }
        : {}),
    });
  }

  async recordRunOutcome(
    sourceId: string,
    outcome: { success: boolean; errorMessage?: string },
  ): Promise<SourceDto> {
    const source = await this.getSourceById(sourceId);
    const nowIso = new Date().toISOString();

    if (outcome.success) {
      const nextStatus =
        source.status === 'DEGRADED' ? 'ACTIVE' : source.status;
      const updated = await this.sources.updateHealth(source.id, {
        consecutiveFailures: 0,
        lastSuccessAt: nowIso,
        ...(nextStatus !== source.status ? { status: nextStatus } : {}),
      });
      if (!updated) throw new SourceNotFoundError(source.id);
      return updated;
    }

    const consecutiveFailures = source.health.consecutiveFailures + 1;
    const shouldDegrade =
      consecutiveFailures >= DEGRADED_FAILURE_THRESHOLD &&
      source.status === 'ACTIVE';

    const updated = await this.sources.updateHealth(source.id, {
      consecutiveFailures,
      lastFailureAt: nowIso,
      ...(outcome.errorMessage ? { lastError: outcome.errorMessage } : {}),
      ...(shouldDegrade ? { status: 'DEGRADED' } : {}),
    });
    if (!updated) throw new SourceNotFoundError(source.id);
    return updated;
  }

  async listIngestionRuns(
    query: IngestionRunQueryDto,
  ): Promise<PaginatedIngestionRunsDto> {
    return this.runs.list(query);
  }
}
