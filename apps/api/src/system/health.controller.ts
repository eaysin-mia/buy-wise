import {
  type BeforeApplicationShutdown,
  Controller,
  Get,
} from '@nestjs/common';
import { Public } from '#infra/auth/auth.decorators.js';
import { DatabaseHealthService } from '#infra/database/database-health.service.js';
import { SkipRateLimit } from '#infra/rate-limit/rate-limit.decorators.js';

@Controller()
@Public()
@SkipRateLimit()
export class HealthController implements BeforeApplicationShutdown {
  constructor(private readonly databaseHealth: DatabaseHealthService) {}

  beforeApplicationShutdown(): void {
    this.databaseHealth.markShuttingDown();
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
    return this.databaseHealth.checkReady();
  }
}
