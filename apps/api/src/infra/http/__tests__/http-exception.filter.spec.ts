import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ErrorCode } from '@buywise/dtos';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { DomainError, HttpExceptionFilter } from '../http-exception.filter.js';

@Controller('test-errors')
class TestErrorController {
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

  @Get('domain-quota')
  domainQuota(): never {
    throw new DomainError(
      ErrorCode.AI_QUOTA_EXCEEDED,
      'Limit reached',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

describe('HttpExceptionFilter', () => {
  async function createApp() {
    const moduleRef = await Test.createTestingModule({
      controllers: [TestErrorController],
      providers: [
        HttpExceptionFilter,
        { provide: APP_FILTER, useExisting: HttpExceptionFilter },
      ],
    }).compile();

    const app = moduleRef.createNestApplication();
    await app.init();
    return app;
  }

  it('maps standard HttpException statuses to typed ErrorCode', async () => {
    const app = await createApp();
    try {
      const res = await request(app.getHttpAdapter().getInstance())
        .get('/test-errors/not-found')
        .expect(HttpStatus.NOT_FOUND);

      expect(res.body).toMatchObject({
        error: {
          code: ErrorCode.NOT_FOUND,
          message: 'Product missing',
          statusCode: HttpStatus.NOT_FOUND,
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

  it('preserves DomainError code and status', async () => {
    const app = await createApp();
    try {
      const res = await request(app.getHttpAdapter().getInstance())
        .get('/test-errors/domain-quota')
        .expect(HttpStatus.TOO_MANY_REQUESTS);

      expect(res.body).toMatchObject({
        error: {
          code: ErrorCode.AI_QUOTA_EXCEEDED,
          message: 'Limit reached',
        },
      });
    } finally {
      await app.close();
    }
  });
});
