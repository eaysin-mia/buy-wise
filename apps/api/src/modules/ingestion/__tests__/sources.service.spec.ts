import { Test } from '@nestjs/testing';
import type { SourceDto } from '@buywise/dtos/sources';
import { describe, expect, it, vi } from 'vitest';
import { AdminAuditLogService } from '#modules/admin/application/admin-audit-log.service.js';
import { JobQueueService } from '../application/job-queue.service.js';
import { SourcesService } from '../application/sources.service.js';
import { InvalidSourceOperationError } from '../domain/ingestion.errors.js';
import { IngestionRunRepository } from '../repositories/ingestion-run/ingestion-run.repository.js';
import { SourceRepository } from '../repositories/source/source.repository.js';

function makeSource(overrides: Partial<SourceDto> = {}): SourceDto {
  return {
    id: '507f1f77bcf86cd799439011',
    key: 'daraz-bd',
    name: 'Daraz BD',
    type: 'MARKETPLACE',
    domain: 'daraz.com.bd',
    baseUrl: 'https://www.daraz.com.bd',
    countries: ['BD'],
    ingestion: 'WEB_PAGE',
    adapterKey: 'daraz-bd',
    capabilities: ['LISTINGS'],
    trust: {},
    policy: {
      respectsRobotsTxt: true,
      rateLimitPerMinute: 30,
      storeFullText: false,
      maxExcerptChars: 500,
      imageRights: 'LINK_ONLY',
    },
    affiliate: { enabled: false },
    health: { consecutiveFailures: 0 },
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

async function createService(mocks: {
  sources?: Partial<SourceRepository>;
  runs?: Partial<IngestionRunRepository>;
  jobs?: Partial<JobQueueService>;
  auditLog?: Partial<AdminAuditLogService>;
}): Promise<SourcesService> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      SourcesService,
      { provide: SourceRepository, useValue: mocks.sources ?? {} },
      { provide: IngestionRunRepository, useValue: mocks.runs ?? {} },
      { provide: JobQueueService, useValue: mocks.jobs ?? {} },
      {
        provide: AdminAuditLogService,
        useValue: mocks.auditLog ?? { record: vi.fn() },
      },
    ],
  }).compile();
  return moduleRef.get(SourcesService);
}

describe('SourcesService', () => {
  it('transitions source to DEGRADED after 3 consecutive failures and recovers on success', async () => {
    let current = makeSource({ health: { consecutiveFailures: 2 } });
    const service = await createService({
      sources: {
        findById: vi.fn(async () => current),
        updateHealth: vi.fn(async (_id, input) => {
          current = makeSource({
            ...current,
            status: input.status ?? current.status,
            health: {
              ...current.health,
              consecutiveFailures: input.consecutiveFailures,
            },
          });
          return current;
        }),
      },
    });

    const degraded = await service.recordRunOutcome(current.id, {
      success: false,
      errorMessage: 'timeout',
    });
    expect(degraded.status).toBe('DEGRADED');
    expect(degraded.health.consecutiveFailures).toBe(3);

    const recovered = await service.recordRunOutcome(current.id, {
      success: true,
    });
    expect(recovered.status).toBe('ACTIVE');
    expect(recovered.health.consecutiveFailures).toBe(0);
  });

  it('disables source and records SOURCE_DISABLE audit entry', async () => {
    const source = makeSource();
    const record = vi.fn(async () => ({
      id: 'audit-1',
      actorUserId: 'admin-1',
      action: 'SOURCE_DISABLE' as const,
      targetType: 'SOURCE' as const,
      targetId: source.id,
      summary: 'Disabled',
      createdAt: '2026-01-01T00:00:00.000Z',
    }));

    const service = await createService({
      sources: {
        findById: vi.fn(async () => source),
        updateById: vi.fn(async (_id, dto) => ({ ...source, ...dto })),
      },
      auditLog: { record },
    });

    const disabled = await service.disableSource(source.id, 'admin-1');
    expect(disabled.status).toBe('DISABLED');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin-1',
        action: 'SOURCE_DISABLE',
        targetType: 'SOURCE',
        targetId: source.id,
      }),
    );
  });

  it('triggers a manual job for ACTIVE source and rejects DISABLED source with InvalidSourceOperationError', async () => {
    const active = makeSource({ status: 'ACTIVE' });
    const disabled = makeSource({ status: 'DISABLED' });
    const enqueue = vi.fn(async () => ({
      id: '65f1a2b3c4d5e6f7a8b9c099',
      type: 'REFRESH_LISTING' as const,
      payload: { sourceId: active.id },
      status: 'QUEUED' as const,
      isLive: true,
      runAt: '2026-01-01T00:00:00.000Z',
      attempts: 0,
      maxAttempts: 5,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: '2026-01-31T00:00:00.000Z',
    }));

    const activeService = await createService({
      sources: { findById: vi.fn(async () => active) },
      jobs: { enqueue },
    });
    const res = await activeService.triggerManualRun(active.id, {
      kind: 'SEARCH',
      query: 'sony xm5',
    });
    expect(res).toEqual({
      jobId: '65f1a2b3c4d5e6f7a8b9c099',
      sourceId: active.id,
      status: 'QUEUED',
    });

    const disabledService = await createService({
      sources: { findById: vi.fn(async () => disabled) },
      jobs: { enqueue },
    });
    await expect(
      disabledService.triggerManualRun(disabled.id, { kind: 'SEARCH' }),
    ).rejects.toThrow(InvalidSourceOperationError);
  });

  it('excludes DISABLED sources from public listing and rejects mismatched manual run URLs', async () => {
    const active = makeSource({ status: 'ACTIVE' });
    const listMock = vi.fn(async () => ({ items: [active], nextCursor: null }));
    const service = await createService({
      sources: {
        list: listMock,
        findById: vi.fn(async () => active),
      },
      jobs: { enqueue: vi.fn() },
    });

    await service.listPublicSources({ limit: 20, status: 'DISABLED' });
    expect(listMock).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 20, status: undefined }),
      { excludeDisabled: true },
    );

    await expect(
      service.triggerManualRun(active.id, {
        kind: 'LISTING_REFRESH',
        url: 'https://other-site.example.com/item',
      }),
    ).rejects.toThrow(InvalidSourceOperationError);
  });

  it('batches findSourcesByIds through SourceRepository', async () => {
    const source = makeSource();
    const findByIds = vi.fn(async () => [source]);
    const service = await createService({
      sources: { findByIds },
    });

    const result = await service.findSourcesByIds([source.id]);
    expect(findByIds).toHaveBeenCalledWith([source.id]);
    expect(result).toEqual([source]);
  });
});
