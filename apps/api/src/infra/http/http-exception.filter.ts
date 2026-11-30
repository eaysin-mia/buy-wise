import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ErrorCode } from '@buywise/dtos/common';
import type { Request, Response } from 'express';

export class DomainError extends HttpException {
  readonly code: ErrorCode;

  constructor(
    code: ErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
  ) {
    super({ code, message }, status);
    this.code = code;
  }
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCode.INTERNAL_ERROR;
    let message = 'Internal server error';

    if (exception instanceof DomainError) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const record = res as Record<string, unknown>;
        message =
          typeof record['message'] === 'string'
            ? record['message']
            : Array.isArray(record['message'])
              ? record['message'].join('; ')
              : exception.message;
        if (typeof record['code'] === 'string') {
          code = record['code'];
        } else if (status === HttpStatus.BAD_REQUEST) {
          code = ErrorCode.VALIDATION_ERROR;
        } else if (status === HttpStatus.UNAUTHORIZED) {
          code = ErrorCode.UNAUTHORIZED;
        } else if (status === HttpStatus.FORBIDDEN) {
          code = ErrorCode.FORBIDDEN;
        } else if (status === HttpStatus.NOT_FOUND) {
          code = ErrorCode.NOT_FOUND;
        } else if (status === HttpStatus.TOO_MANY_REQUESTS) {
          code = ErrorCode.RATE_LIMIT_EXCEEDED;
        }
      }
    } else {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      error: {
        code,
        message,
        statusCode: status,
        path: request.url,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
