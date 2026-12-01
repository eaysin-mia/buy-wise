import { Injectable } from '@nestjs/common';
import type {
  CreateSourceDto,
  IngestionRunQueryDto,
  PaginatedIngestionRunsDto,
  PaginatedSourcesDto,
  SourceDto,
  SourceQueryDto,
  UpdateSourceDto,
} from '@buywise/dtos/sources';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { SourceNotFoundError } from '#modules/ingestion/ingestion.errors.js';
import { IngestionRunRepository } from '../repositories/ingestion-run/ingestion-run.repository.js';
import { SourceRepository } from '../repositories/source/source.repository.js';

const DEGRADED_FAILURE_THRESHOLD = 3;

@Injectable()
export class SourcesDomain {
  constructor(
    private readonly sources: SourceRepository,
    private readonly runs: IngestionRunRepository,
    private readonly auditLog: AdminAuditLogService,
  ) {}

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
