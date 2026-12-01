import { Controller, Get, HttpStatus } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { HttpExceptionFilter } from '../../http/http-exception.filter.js';
import { OptionalAuth, Public, Roles } from '../auth.decorators.js';
import { AuthGuard } from '../auth.guard.js';
import { AUTH_INSTANCE } from '../auth.instance.js';
import { RolesGuard } from '../roles.guard.js';

@Controller('test-auth')
class TestAuthController {
  @Get('public')
  @Public()
  publicRoute(): { ok: boolean } {
    return { ok: true };
  }

  @Get('optional')
  @OptionalAuth()
  optionalRoute(): { ok: boolean } {
    return { ok: true };
  }

  @Get('user')
  userRoute(): { ok: boolean } {
    return { ok: true };
  }

  @Get('admin')
  @Roles('admin', 'editor')
  adminRoute(): { ok: boolean } {
    return { ok: true };
  }
}

function makeSession(
  overrides: Partial<AuthSessionDto['user']> = {},
): AuthSessionDto {
  return {
    user: {
      id: 'user-1',
      email: 'alice@example.com',
      name: 'Alice',
      role: 'user',
      emailVerified: true,
      banned: false,
      ...overrides,
    },
    session: {
      id: 'sess-1',
      userId: 'user-1',
      expiresAt: '2026-12-08T00:00:00.000Z',
    },
  };
}

describe('AuthGuard & RolesGuard', () => {
  async function createApp(sessionValue: AuthSessionDto | null) {
    const getSession = vi.fn(async () => sessionValue);
    const moduleRef = await Test.createTestingModule({
      controllers: [TestAuthController],
      providers: [
        Reflector,
        {
          provide: AUTH_INSTANCE,
          useValue: { api: { getSession } },
        },
        AuthGuard,
        RolesGuard,
        HttpExceptionFilter,
        { provide: APP_GUARD, useExisting: AuthGuard },
        { provide: APP_GUARD, useExisting: RolesGuard },
        { provide: APP_FILTER, useExisting: HttpExceptionFilter },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();
    return { app, getSession };
  }

  it('skips getSession on @Public(), allows null on @OptionalAuth(), and rejects unauthenticated requests', async () => {
    const { app, getSession } = await createApp(null);
    try {
      const server = app.getHttpAdapter().getInstance();
      await request(server).get('/test-auth/public').expect(HttpStatus.OK);
      expect(getSession).not.toHaveBeenCalled();

      await request(server).get('/test-auth/optional').expect(HttpStatus.OK);
      expect(getSession).toHaveBeenCalledWith({ headers: expect.any(Headers) });

      await request(server)
        .get('/test-auth/user')
        .expect(HttpStatus.UNAUTHORIZED);
    } finally {
      await app.close();
    }
  });

  it('bypasses cookieCache on @Roles(...) routes and rejects banned accounts', async () => {
    const { app, getSession } = await createApp(
      makeSession({ role: 'editor' }),
    );
    try {
      const server = app.getHttpAdapter().getInstance();
      await request(server).get('/test-auth/admin').expect(HttpStatus.OK);
      expect(getSession).toHaveBeenCalledWith({
        headers: expect.any(Headers),
        query: { disableCookieCache: true },
      });
    } finally {
      await app.close();
    }

    const { app: bannedApp } = await createApp(
      makeSession({ banned: true, banReason: 'Abuse' }),
    );
    try {
      await request(bannedApp.getHttpAdapter().getInstance())
        .get('/test-auth/user')
        .expect(HttpStatus.FORBIDDEN);
    } finally {
      await bannedApp.close();
    }
  });
});
