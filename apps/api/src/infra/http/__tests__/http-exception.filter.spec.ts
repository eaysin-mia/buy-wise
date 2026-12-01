import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ErrorCode } from '@buywise/dtos';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { AppDomainError, AppErrorKind } from '../../errors/app-domain.error.js';
import { HttpExceptionFilter } from '../http-exception.filter.js';
import { requestIdMiddleware } from '../request-id.middleware.js';

const KIND_CASES: ReadonlyArray<{
  kind: AppErrorKind;
  code: ErrorCode;
  status: number;
  retryAfterSeconds?: number;
}> = [
  {
    kind: AppErrorKind.BAD_REQUEST,
    code: ErrorCode.VALIDATION_ERROR,
    status: 400,
  },
  {
    kind: AppErrorKind.UNAUTHORIZED,
    code: ErrorCode.UNAUTHORIZED,
    status: 401,
  },
  { kind: AppErrorKind.FORBIDDEN, code: ErrorCode.FORBIDDEN, status: 403 },
  { kind: AppErrorKind.NOT_FOUND, code: ErrorCode.NOT_FOUND, status: 404 },
  { kind: AppErrorKind.CONFLICT, code: ErrorCode.CONFLICT, status: 409 },
  {
    kind: AppErrorKind.UNPROCESSABLE,
    code: ErrorCode.AI_OUTPUT_INVALID,
    status: 422,
  },
  {
    kind: AppErrorKind.RATE_LIMITED,
    code: ErrorCode.AI_PROVIDER_ERROR,
    status: 429,
    retryAfterSeconds: 45,
  },
  {
    kind: AppErrorKind.BAD_GATEWAY,
    code: ErrorCode.AI_PROVIDER_ERROR,
    status: 502,
  },
  {
    kind: AppErrorKind.SERVICE_UNAVAILABLE,
    code: ErrorCode.AI_PROVIDER_ERROR,
    status: 503,
  },
  { kind: AppErrorKind.INTERNAL, code: ErrorCode.INTERNAL_ERROR, status: 500 },
];

@Controller('test-errors')
class TestErrorController {
  @Get('ok')
  ok(): { ok: boolean } {
    return { ok: true };
  }

  @Get('not-found')
  notFound(): never {
    throw new NotFoundException('Product missing');
  }

  @Get('invalid-custom-code')
  invalidCustomCode(): never {
    throw new HttpException(
      { code: 'NON_EXISTENT_CODE', message: 'Bad input' },
      HttpStatus.BAD_REQUEST,
    );
  }

  @Get('kind/:kind')
  byKind(): never {
    throw new Error('use query or direct route');
  }

  @Get('app-domain/:index')
  appDomain(): never {
    throw new AppDomainError(ErrorCode.NOT_FOUND, 'Unused');
  }

  @Get('boom')
  boom(): never {
    throw new Error('Unexpected explosion');
  }
}

@Controller('test-kinds')
class TestKindController {
  @Get('BAD_REQUEST')
  badRequest(): never {
    throw new AppDomainError(
      ErrorCode.VALIDATION_ERROR,
      'bad',
      AppErrorKind.BAD_REQUEST,
    );
  }
  @Get('UNAUTHORIZED')
  unauthorized(): never {
    throw new AppDomainError(
      ErrorCode.UNAUTHORIZED,
      'unauth',
      AppErrorKind.UNAUTHORIZED,
    );
  }
  @Get('FORBIDDEN')
  forbidden(): never {
    throw new AppDomainError(
      ErrorCode.FORBIDDEN,
      'forbid',
      AppErrorKind.FORBIDDEN,
    );
  }
  @Get('NOT_FOUND')
  notFound(): never {
    throw new AppDomainError(
      ErrorCode.NOT_FOUND,
      'missing',
      AppErrorKind.NOT_FOUND,
    );
  }
  @Get('CONFLICT')
  conflict(): never {
    throw new AppDomainError(
      ErrorCode.CONFLICT,
      'conflict',
      AppErrorKind.CONFLICT,
    );
  }
  @Get('UNPROCESSABLE')
  unprocessable(): never {
    throw new AppDomainError(
      ErrorCode.AI_OUTPUT_INVALID,
      'invalid json',
      AppErrorKind.UNPROCESSABLE,
    );
  }
  @Get('RATE_LIMITED')
  rateLimited(): never {
    throw new AppDomainError(ErrorCode.AI_PROVIDER_ERROR, 'rate limited', {
      kind: AppErrorKind.RATE_LIMITED,
      retryAfterSeconds: 45,
    });
  }
  @Get('BAD_GATEWAY')
  badGateway(): never {
    throw new AppDomainError(
      ErrorCode.AI_PROVIDER_ERROR,
      'upstream',
      AppErrorKind.BAD_GATEWAY,
    );
  }
  @Get('SERVICE_UNAVAILABLE')
  serviceUnavailable(): never {
    throw new AppDomainError(
      ErrorCode.AI_PROVIDER_ERROR,
      'embeddings down',
      AppErrorKind.SERVICE_UNAVAILABLE,
    );
  }
  @Get('INTERNAL')
  internal(): never {
    throw new AppDomainError(
      ErrorCode.INTERNAL_ERROR,
      'internal',
      AppErrorKind.INTERNAL,
    );
  }
}

describe('HttpExceptionFilter & requestIdMiddleware', () => {
  async function createApp() {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestErrorController, TestKindController],
      providers: [
        HttpExceptionFilter,
        { provide: APP_FILTER, useExisting: HttpExceptionFilter },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    app.use(requestIdMiddleware);
    await app.init();
    return app;
  }

  it('maps standard HttpException statuses to typed ErrorCode and generates x-request-id', async () => {
    const app = await createApp();
    try {
      const res = await request(app.getHttpAdapter().getInstance())
        .get('/test-errors/not-found')
        .expect(HttpStatus.NOT_FOUND);

      expect(res.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );
      expect(res.body).toMatchObject({
        error: {
          code: ErrorCode.NOT_FOUND,
          message: 'Product missing',
          statusCode: HttpStatus.NOT_FOUND,
          requestId: res.headers['x-request-id'],
        },
      });
    } finally {
      await app.close();
    }
  });

  it('falls back to status-mapped ErrorCode when custom code is unrecognized', async () => {
    const app = await createApp();
    try {
      const res = await request(app.getHttpAdapter().getInstance())
        .get('/test-errors/invalid-custom-code')
        .expect(HttpStatus.BAD_REQUEST);

      expect(res.body).toMatchObject({
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Bad input',
        },
      });
    } finally {
      await app.close();
    }
  });

  it('translates all AppDomainError kinds cleanly including Retry-After headers', async () => {
    const app = await createApp();
    try {
      const server = app.getHttpAdapter().getInstance();
      for (const testCase of KIND_CASES) {
        const res = await request(server)
          .get(`/test-kinds/${testCase.kind}`)
          .expect(testCase.status);

        expect(res.body).toMatchObject({
          error: {
            code: testCase.code,
            statusCode: testCase.status,
          },
        });
        if (testCase.retryAfterSeconds !== undefined) {
          expect(res.headers['retry-after']).toBe(
            String(testCase.retryAfterSeconds),
          );
        }
      }
    } finally {
      await app.close();
    }
  });

  it('preserves incoming x-request-id on unhandled 500 errors and logs structured correlation ID', async () => {
    const loggerSpy = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const app = await createApp();
    try {
      const res = await request(app.getHttpAdapter().getInstance())
        .get('/test-errors/boom')
        .set('x-request-id', 'req-trace-123')
        .expect(HttpStatus.INTERNAL_SERVER_ERROR);

      expect(res.headers['x-request-id']).toBe('req-trace-123');
      expect(res.body).toMatchObject({
        error: {
          code: ErrorCode.INTERNAL_ERROR,
          statusCode: 500,
          requestId: 'req-trace-123',
        },
      });
      expect(loggerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          requestId: 'req-trace-123',
          method: 'GET',
          path: '/test-errors/boom',
        }),
        expect.any(String),
      );
    } finally {
      loggerSpy.mockRestore();
      await app.close();
    }
  });
});
