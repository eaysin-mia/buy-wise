import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export interface DatabaseHealthStatus {
  readonly status: 'ready';
  readonly timestamp: string;
}

@Injectable()
export class DatabaseHealthService {
  private shuttingDown = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  markShuttingDown(): void {
    this.shuttingDown = true;
  }

  async checkReady(): Promise<DatabaseHealthStatus> {
    if (this.shuttingDown) {
      throw new ServiceUnavailableException('Server is shutting down');
    }

    if (!this.connection.db || this.connection.readyState !== 1) {
      throw new ServiceUnavailableException('Database connection is not ready');
    }

    try {
      await this.connection.db.admin().ping();
    } catch {
      throw new ServiceUnavailableException('Database ping failed');
    }

    return {
      status: 'ready',
      timestamp: new Date().toISOString(),
    };
  }
}
