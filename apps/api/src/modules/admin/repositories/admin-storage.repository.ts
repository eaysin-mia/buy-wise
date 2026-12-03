import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

@Injectable()
export class AdminStorageRepository {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  async readDbStats(): Promise<{
    readonly dataSizeBytes: number;
    readonly indexSizeBytes: number;
  }> {
    const db = this.connection.db;
    if (!db) {
      return { dataSizeBytes: 0, indexSizeBytes: 0 };
    }
    const stats = await db.stats();
    const dataSizeBytes =
      typeof stats.dataSize === 'number'
        ? Math.max(0, Math.round(stats.dataSize))
        : 0;
    const indexSizeBytes =
      typeof stats.indexSize === 'number'
        ? Math.max(0, Math.round(stats.indexSize))
        : 0;
    return { dataSizeBytes, indexSizeBytes };
  }
}
