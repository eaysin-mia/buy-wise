import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode, ErrorCodeSchema } from '@buywise/dtos';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  AppDomainError,
  type AppErrorKind,
} from '../errors/app-domain.error.js';
import { getRequestId } from './request-id.middleware.js';

const HttpErrorBodySchema = z.object({
  message: z.union([z.string(), z.array(z.string())]).optional(),
  code: z.string().optional(),
});

const STATUS_TO_ERROR_CODE: Readonly<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.UNAUTHORIZED]: ErrorCode.UNAUTHORIZED,
  [HttpStatus.FORBIDDEN]: ErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: ErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: ErrorCode.CONFLICT,
  [HttpStatus.UNPROCESSABLE_ENTITY]: ErrorCode.VALIDATION_ERROR,
  [HttpStatus.TOO_MANY_REQUESTS]: ErrorCode.RATE_LIMIT_EXCEEDED,
};

const APP_ERROR_KIND_TO_STATUS: Readonly<Record<AppErrorKind, HttpStatus>> = {
  BAD_REQUEST: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  CONFLICT: HttpStatus.CONFLICT,
  UNPROCESSABLE: HttpStatus.UNPROCESSABLE_ENTITY,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  BAD_GATEWAY: HttpStatus.BAD_GATEWAY,
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  INTERNAL: HttpStatus.INTERNAL_SERVER_ERROR,
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = getRequestId(request);

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: ErrorCode = ErrorCode.INTERNAL_ERROR;
    let message = 'Internal server error';

    if (exception instanceof AppDomainError) {
      status = APP_ERROR_KIND_TO_STATUS[exception.kind];
      code = exception.code;
      message = exception.message;
      if (typeof exception.retryAfterSeconds === 'number') {
        response.setHeader('Retry-After', String(exception.retryAfterSeconds));
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const mappedStatusCode = STATUS_TO_ERROR_CODE[status];
      if (mappedStatusCode) {
        code = mappedStatusCode;
      }

      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else {
        const parsed = HttpErrorBodySchema.safeParse(res);
        if (parsed.success) {
          if (typeof parsed.data.message === 'string') {
            message = parsed.data.message;
          } else if (Array.isArray(parsed.data.message)) {
            message = parsed.data.message.join('; ');
          } else {
            message = exception.message;
          }

          if (parsed.data.code) {
            const parsedCode = ErrorCodeSchema.safeParse(parsed.data.code);
            if (parsedCode.success) {
              code = parsedCode.data;
            }
          }
        }
      }
    } else {
      this.logger.error(
        {
          message: `Unhandled error on ${request.method} ${request.url}`,
          requestId,
          method: request.method,
          path: request.url,
        },
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      error: {
        code,
        message,
        statusCode: status,
        path: request.url,
        ...(requestId ? { requestId } : {}),
        timestamp: new Date().toISOString(),
      },
    });
  }
}
