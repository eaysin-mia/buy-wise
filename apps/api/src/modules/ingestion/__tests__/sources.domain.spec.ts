import { Test } from '@nestjs/testing';
import type { SourceDto } from '@buywise/dtos/sources';
import { describe, expect, it, vi } from 'vitest';
import { AdminAuditLogService } from '#modules/admin/domain/admin-audit-log.service.js';
import { SourcesDomain } from '../domain/sources.domain.js';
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

async function createDomain(mocks: {
  sources?: Partial<SourceRepository>;
  runs?: Partial<IngestionRunRepository>;
  auditLog?: Partial<AdminAuditLogService>;
}): Promise<SourcesDomain> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      SourcesDomain,
      { provide: SourceRepository, useValue: mocks.sources ?? {} },
      { provide: IngestionRunRepository, useValue: mocks.runs ?? {} },
      {
        provide: AdminAuditLogService,
        useValue: mocks.auditLog ?? { record: vi.fn() },
      },
    ],
  }).compile();
  return moduleRef.get(SourcesDomain);
}

describe('SourcesDomain', () => {
  it('transitions source to DEGRADED after 3 consecutive failures and recovers on success', async () => {
    let current = makeSource({ health: { consecutiveFailures: 2 } });
    const domain = await createDomain({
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

    const degraded = await domain.recordRunOutcome(current.id, {
      success: false,
      errorMessage: 'timeout',
    });
    expect(degraded.status).toBe('DEGRADED');
    expect(degraded.health.consecutiveFailures).toBe(3);

    const recovered = await domain.recordRunOutcome(current.id, {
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

    const domain = await createDomain({
      sources: {
        findById: vi.fn(async () => source),
        updateById: vi.fn(async (_id, dto) => ({ ...source, ...dto })),
      },
      auditLog: { record },
    });

    const disabled = await domain.disableSource(source.id, 'admin-1');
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
});
