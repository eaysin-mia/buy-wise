import {
  type BeforeApplicationShutdown,
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { Public } from '#infra/auth/auth.decorators.js';
import { SkipRateLimit } from '#infra/rate-limit/rate-limit.decorators.js';

@Controller()
@Public()
@SkipRateLimit()
export class HealthController implements BeforeApplicationShutdown {
  private shuttingDown = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  beforeApplicationShutdown(): void {
    this.shuttingDown = true;
  }

  @Get('health')
  checkHealth(): { status: 'ok'; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  async checkReady(): Promise<{ status: 'ready'; timestamp: string }> {
    if (this.shuttingDown) {
      throw new ServiceUnavailableException('Server is shutting down');
    }

    const db = this.connection.db;
    if (!db || this.connection.readyState !== 1) {
      throw new ServiceUnavailableException('Database connection is not ready');
    }

    try {
      await db.admin().ping();
    } catch {
      throw new ServiceUnavailableException('Database ping failed');
    }

    return {
      status: 'ready',
      timestamp: new Date().toISOString(),
    };
  }
}
