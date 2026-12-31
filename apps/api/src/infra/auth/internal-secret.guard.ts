import { timingSafeEqual } from 'node:crypto';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { ApiEnv } from '../env.js';

@Injectable()
export class InternalSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService<ApiEnv, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const expected = this.config.get('INTERNAL_JOB_SECRET', { infer: true });
    if (!expected) {
      throw new ForbiddenException('Internal job secret is not configured');
    }

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers['x-internal-secret'];
    const headerSecret = Array.isArray(header) ? header[0] : header;
    const authorization = request.headers.authorization;
    const bearerSecret =
      typeof authorization === 'string' &&
      authorization.toLowerCase().startsWith('bearer ')
        ? authorization.slice(7).trim()
        : undefined;
    const provided = headerSecret ?? bearerSecret;

    if (!provided) {
      throw new UnauthorizedException('Missing x-internal-secret header');
    }

    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');

    if (
      expectedBuf.length !== providedBuf.length ||
      !timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new ForbiddenException('Invalid internal secret');
    }

    return true;
  }
}
