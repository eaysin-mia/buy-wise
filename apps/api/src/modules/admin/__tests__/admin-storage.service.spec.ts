import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  ATLAS_M0_LIMIT_BYTES,
  AdminStorageService,
} from '../application/admin-storage.service.js';
import { AdminStorageRepository } from '../repositories/admin-storage.repository.js';

describe('AdminStorageService', () => {
  it('reports limitReached false when totalBytes is below 400 MB', async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AdminStorageService,
        {
          provide: AdminStorageRepository,
          useValue: {
            readDbStats: vi.fn().mockResolvedValue({
              dataSizeBytes: 100 * 1024 * 1024,
              indexSizeBytes: 20 * 1024 * 1024,
            }),
          },
        },
      ],
    }).compile();

    const service = mod.get(AdminStorageService);
    const stats = await service.getStorageStats();
    expect(stats.totalBytes).toBe(120 * 1024 * 1024);
    expect(stats.limitBytes).toBe(ATLAS_M0_LIMIT_BYTES);
    expect(stats.limitReached).toBe(false);
    expect(await service.isStorageLimitReached()).toBe(false);
  });

  it('reports limitReached true when totalBytes reaches 400 MB', async () => {
    const mod = await Test.createTestingModule({
      providers: [
        AdminStorageService,
        {
          provide: AdminStorageRepository,
          useValue: {
            readDbStats: vi.fn().mockResolvedValue({
              dataSizeBytes: 350 * 1024 * 1024,
              indexSizeBytes: 50 * 1024 * 1024,
            }),
          },
        },
      ],
    }).compile();

    const service = mod.get(AdminStorageService);
    const stats = await service.getStorageStats();
    expect(stats.limitReached).toBe(true);
    expect(stats.usagePercent).toBe(100);
    expect(await service.isStorageLimitReached()).toBe(true);
  });
});
