import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { DatabaseHealthService } from '#infra/database/database-health.service.js';
import { getConnectionToken } from '@nestjs/mongoose';
import { HealthController } from '../health.controller.js';

describe('HealthController', () => {
  it('returns ok on /health without calling database', async () => {
    const ping = vi.fn();
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        DatabaseHealthService,
        {
          provide: getConnectionToken(),
          useValue: {
            readyState: 0,
            db: { admin: () => ({ ping }) },
          },
        },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const res = controller.checkHealth();
    expect(res.status).toBe('ok');
    expect(ping).not.toHaveBeenCalled();
  });

  it('returns ready on /ready when MongoDB ping succeeds and throws 503 when down', async () => {
    let readyState = 1;
    const ping = vi.fn(async () => ({ ok: 1 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        DatabaseHealthService,
        {
          provide: getConnectionToken(),
          useValue: {
            get readyState() {
              return readyState;
            },
            db: { admin: () => ({ ping }) },
          },
        },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    const ready = await controller.checkReady();
    expect(ready.status).toBe('ready');
    expect(ping).toHaveBeenCalledTimes(1);

    readyState = 0;
    await expect(controller.checkReady()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('returns 503 on /ready after beforeApplicationShutdown()', async () => {
    const ping = vi.fn(async () => ({ ok: 1 }));
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        DatabaseHealthService,
        {
          provide: getConnectionToken(),
          useValue: {
            readyState: 1,
            db: { admin: () => ({ ping }) },
          },
        },
      ],
    }).compile();

    const controller = moduleRef.get(HealthController);
    await expect(controller.checkReady()).resolves.toMatchObject({
      status: 'ready',
    });

    controller.beforeApplicationShutdown();
    await expect(controller.checkReady()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
