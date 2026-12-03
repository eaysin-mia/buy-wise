import { Controller, Get, HttpStatus, Param, Post } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { HttpExceptionFilter } from '../../http/http-exception.filter.js';
import { RateLimit, SkipRateLimit } from '../rate-limit.decorators.js';
import { RateLimitGuard } from '../rate-limit.guard.js';
import { RateLimitService } from '../rate-limit.service.js';

@Controller('test-rl')
class TestRateLimitController {
  @Get('limited')
  @RateLimit({ scope: 'ip', max: 2, windowSeconds: 60 })
  limited(): { ok: boolean } {
    return { ok: true };
  }

  @Post('product/:id/refresh')
  @RateLimit({ scope: 'product', max: 1, windowSeconds: 3600, paramName: 'id' })
  refresh(@Param('id') id: string): { id: string } {
    return { id };
  }

  @Get('default-a')
  defaultA(): { route: string } {
    return { route: 'a' };
  }

  @Get('default-b')
  defaultB(): { route: string } {
    return { route: 'b' };
  }

  @Get('health')
  @SkipRateLimit()
  health(): { ok: boolean } {
    return { ok: true };
  }
}

describe('RateLimitGuard', () => {
  async function createApp() {
    const counts = new Map<string, number>();
    const keysSeen: string[] = [];
    const rateLimitService: Pick<RateLimitService, 'consume'> = {
      consume: async ({ key, max, windowSeconds }) => {
        keysSeen.push(key);
        const next = (counts.get(key) ?? 0) + 1;
        counts.set(key, next);
        return {
          allowed: next <= max,
          count: next,
          limit: max,
          remaining: Math.max(0, max - next),
          resetEpochSeconds: 1_800_000_000,
          retryAfterSeconds: windowSeconds,
        };
      },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [TestRateLimitController],
      providers: [
        Reflector,
        { provide: RateLimitService, useValue: rateLimitService },
        RateLimitGuard,
        HttpExceptionFilter,
        { provide: APP_GUARD, useExisting: RateLimitGuard },
        { provide: APP_FILTER, useExisting: HttpExceptionFilter },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();
    return { app, keysSeen };
  }

  it('allows requests under limit, sets X-RateLimit headers, and returns 429 RATE_LIMIT_EXCEEDED when exceeded', async () => {
    const { app } = await createApp();
    try {
      const server = app.getHttpAdapter().getInstance();
      const first = await request(server)
        .get('/test-rl/limited')
        .expect(HttpStatus.OK);
      expect(first.headers['x-ratelimit-limit']).toBe('2');
      expect(first.headers['x-ratelimit-remaining']).toBe('1');

      await request(server).get('/test-rl/limited').expect(HttpStatus.OK);

      const blocked = await request(server)
        .get('/test-rl/limited')
        .expect(HttpStatus.TOO_MANY_REQUESTS);

      expect(blocked.headers['retry-after']).toBe('60');
      expect(blocked.body).toMatchObject({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
        },
      });
    } finally {
      await app.close();
    }
  });

  it('shares the default IP bucket across unannotated routes, scopes product limits, and bypasses @SkipRateLimit()', async () => {
    const { app, keysSeen } = await createApp();
    try {
      const server = app.getHttpAdapter().getInstance();

      await request(server).get('/test-rl/default-a').expect(HttpStatus.OK);
      await request(server).get('/test-rl/default-b').expect(HttpStatus.OK);
      expect(keysSeen[0]).toBe(keysSeen[1]);
      expect(keysSeen[0]?.endsWith(':default')).toBe(true);

      await request(server)
        .post('/test-rl/product/prod-1/refresh')
        .expect(HttpStatus.CREATED);
      await request(server)
        .post('/test-rl/product/prod-1/refresh')
        .expect(HttpStatus.TOO_MANY_REQUESTS);
      await request(server)
        .post('/test-rl/product/prod-2/refresh')
        .expect(HttpStatus.CREATED);

      for (let i = 0; i < 5; i += 1) {
        await request(server).get('/test-rl/health').expect(HttpStatus.OK);
      }
    } finally {
      await app.close();
    }
  });
});
