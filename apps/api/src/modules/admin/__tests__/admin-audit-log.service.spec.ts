import { describe, expect, it, vi } from 'vitest';
import type { AdminAuditLogDto } from '@buywise/dtos/admin';
import type { ClientSession } from 'mongoose';
import { AdminAuditLogService } from '../domain/admin-audit-log.service.js';
import type { AdminAuditLogRepository } from '../repositories/admin-audit-log.repository.js';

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

  it('delegates record() to repository with optional session', async () => {
    const createMock = vi.fn<AdminAuditLogRepository['create']>(
      async () => sampleEntry,
    );
    const findManyMock = vi.fn<AdminAuditLogRepository['findMany']>();
    const repo = {
      create: createMock,
      findMany: findManyMock,
    } as unknown as AdminAuditLogRepository;

    const service = new AdminAuditLogService(repo);
    const fakeSession = {} as ClientSession;

    const result = await service.record(
      {
        actorUserId: 'user-admin-1',
        action: 'PRODUCT_MERGE',
        targetType: 'PRODUCT',
        targetId: '65f1a2b3c4d5e6f7a8b9c0d2',
        summary: 'Merged product A into B',
      },
      fakeSession,
    );

    expect(result).toEqual(sampleEntry);
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PRODUCT_MERGE' }),
      fakeSession,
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
    const repo = {
      create: createMock,
      findMany: findManyMock,
    } as unknown as AdminAuditLogRepository;

    const service = new AdminAuditLogService(repo);
    const res = await service.list({ limit: 20, actorUserId: 'user-admin-1' });

    expect(res.items).toHaveLength(1);
    expect(res.nextCursor).toBeNull();
    expect(findManyMock).toHaveBeenCalledWith({
      limit: 20,
      actorUserId: 'user-admin-1',
    });
  });
});
