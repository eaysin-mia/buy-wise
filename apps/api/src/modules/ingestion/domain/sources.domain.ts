import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import type {
  CreateSourceDto,
  IngestionRunQueryDto,
  PaginatedIngestionRunsDto,
  PaginatedPublicSourcesDto,
  PaginatedSourcesDto,
  SourceDto,
  SourceQueryDto,
  TriggerSourceRunDto,
  TriggerSourceRunResponseDto,
  UpdateSourceDto,
} from '@buywise/dtos/sources';
import { DomainError } from '#infra/http/http-exception.filter.js';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { SourceNotFoundError } from '#modules/ingestion/ingestion.errors.js';
import { IngestionRunRepository } from '../repositories/ingestion-run/ingestion-run.repository.js';
import { JobRepository } from '../repositories/job/job.repository.js';
import { SourceRepository } from '../repositories/source/source.repository.js';

const DEGRADED_FAILURE_THRESHOLD = 3;

function hostnameMatchesDomain(
  hostname: string,
  sourceDomain: string,
): boolean {
  const host = hostname
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  const domain = sourceDomain
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
  return host === domain || host.endsWith(`.${domain}`);
}

@Injectable()
export class SourcesDomain {
  constructor(
    private readonly sources: SourceRepository,
    private readonly runs: IngestionRunRepository,
    private readonly jobs: JobRepository,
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

  async getSourceById(id: string): Promise<SourceDto> {
    const source = await this.sources.findById(id);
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
      throw new DomainError(
        ErrorCode.VALIDATION_ERROR,
        `Cannot enqueue manual run for disabled source "${source.key}"`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    if (dto.url) {
      let parsed: URL;
      try {
        parsed = new URL(dto.url);
      } catch {
        throw new DomainError(
          ErrorCode.VALIDATION_ERROR,
          `Invalid manual run URL "${dto.url}"`,
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      if (!hostnameMatchesDomain(parsed.hostname, source.domain)) {
        throw new DomainError(
          ErrorCode.VALIDATION_ERROR,
          `URL hostname "${parsed.hostname}" does not match source domain "${source.domain}"`,
          HttpStatus.UNPROCESSABLE_ENTITY,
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
