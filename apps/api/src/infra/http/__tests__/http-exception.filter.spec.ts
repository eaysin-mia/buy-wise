import {
  type ArgumentsHost,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos';
import { describe, expect, it, vi } from 'vitest';
import { DomainError, HttpExceptionFilter } from '../http-exception.filter.js';

function createMockHost(method = 'GET', url = '/v1/test') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method, url }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();

  it('maps standard HttpException statuses to typed ErrorCode', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new NotFoundException('Product missing'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.NOT_FOUND,
          message: 'Product missing',
          statusCode: HttpStatus.NOT_FOUND,
        }),
      }),
    );
  });

  it('falls back to status-mapped ErrorCode when custom code is unrecognized', () => {
    const { host, status, json } = createMockHost();
    filter.catch(
      new HttpException(
        { code: 'NON_EXISTENT_CODE', message: 'Bad input' },
        HttpStatus.BAD_REQUEST,
      ),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Bad input',
        }),
      }),
    );
  });

  it('preserves DomainError code and status', () => {
    const { host, status, json } = createMockHost();
    filter.catch(
      new DomainError(
        ErrorCode.AI_QUOTA_EXCEEDED,
        'Limit reached',
        HttpStatus.TOO_MANY_REQUESTS,
      ),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          code: ErrorCode.AI_QUOTA_EXCEEDED,
          message: 'Limit reached',
        }),
      }),
    );
  });
});
