import { Test } from '@nestjs/testing';
import type { AdminAuditLogDto } from '@buywise/dtos/admin';
import { describe, expect, it, vi } from 'vitest';
import type { TransactionContext } from '#infra/database/transaction.service.js';
import { AdminAuditLogService } from '../application/admin-audit-log.service.js';
import { AdminAuditLogRepository } from '../repositories/admin-audit-log.repository.js';

describe('AdminAuditLogService', () => {
  const sampleEntry: AdminAuditLogDto = {
    id: '65f1a2b3c4d5e6f7a8b9c0d1',
    actorUserId: 'user-admin-1',
    action: 'PRODUCT_MERGE',
    targetType: 'PRODUCT',
    targetId: '65f1a2b3c4d5e6f7a8b9c0d2',
    summary: 'Merged product A into B',
    createdAt: '2026-12-01T00:00:00.000Z',
  };

  it('delegates record() to repository with optional TransactionContext', async () => {
    const createMock = vi.fn<AdminAuditLogRepository['create']>(
      async () => sampleEntry,
    );
    const findManyMock = vi.fn<AdminAuditLogRepository['findMany']>();

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminAuditLogService,
        {
          provide: AdminAuditLogRepository,
          useValue: { create: createMock, findMany: findManyMock },
        },
      ],
    }).compile();

    const service = moduleRef.get(AdminAuditLogService);
    const fakeTx: TransactionContext = { __txBrand: 'TransactionContext' };

    const result = await service.record(
      {
        actorUserId: 'user-admin-1',
        action: 'PRODUCT_MERGE',
        targetType: 'PRODUCT',
        targetId: '65f1a2b3c4d5e6f7a8b9c0d2',
        summary: 'Merged product A into B',
      },
      fakeTx,
    );

    expect(result).toEqual(sampleEntry);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PRODUCT_MERGE' }),
      fakeTx,
    );
  });

  it('delegates list() to repository with cursor query', async () => {
    const createMock = vi.fn<AdminAuditLogRepository['create']>();
    const findManyMock = vi.fn<AdminAuditLogRepository['findMany']>(
      async () => ({
        items: [sampleEntry],
        nextCursor: null,
      }),
    );

    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminAuditLogService,
        {
          provide: AdminAuditLogRepository,
          useValue: { create: createMock, findMany: findManyMock },
        },
      ],
    }).compile();

    const service = moduleRef.get(AdminAuditLogService);
    const res = await service.list({ limit: 20, actorUserId: 'user-admin-1' });

    expect(res.items).toHaveLength(1);
    expect(res.nextCursor).toBeNull();
    expect(findManyMock).toHaveBeenCalledWith({
      limit: 20,
      actorUserId: 'user-admin-1',
    });
  });
});
