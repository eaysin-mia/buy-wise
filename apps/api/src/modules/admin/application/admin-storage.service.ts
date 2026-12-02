import { Injectable } from '@nestjs/common';
import type { StorageStatsResponseDto } from '@buywise/dtos/admin';
import { AdminStorageRepository } from '../repositories/admin-storage.repository.js';

export const ATLAS_M0_LIMIT_BYTES = 400 * 1024 * 1024;

@Injectable()
export class AdminStorageService {
  constructor(private readonly storageRepo: AdminStorageRepository) {}

  async getStorageStats(): Promise<StorageStatsResponseDto> {
    const { dataSizeBytes, indexSizeBytes } =
      await this.storageRepo.readDbStats();
    const totalBytes = dataSizeBytes + indexSizeBytes;
    const usagePercent = Number(
      ((totalBytes / ATLAS_M0_LIMIT_BYTES) * 100).toFixed(2),
    );
    return {
      dataSizeBytes,
      indexSizeBytes,
      totalBytes,
      limitBytes: ATLAS_M0_LIMIT_BYTES,
      usagePercent,
      limitReached: totalBytes >= ATLAS_M0_LIMIT_BYTES,
    };
  }

  async isStorageLimitReached(): Promise<boolean> {
    const stats = await this.getStorageStats();
    return stats.limitReached;
  }
}
