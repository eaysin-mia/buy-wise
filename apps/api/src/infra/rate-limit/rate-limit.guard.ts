import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import type { RequestWithSession } from '../auth/auth.decorators.js';
import { RateLimitExceededError } from '../infra.errors.js';
import {
  RATE_LIMIT_KEY,
  type RateLimitPolicy,
  SKIP_RATE_LIMIT_KEY,
} from './rate-limit.decorators.js';
import { RateLimitService } from './rate-limit.service.js';

const DEFAULT_ANON_MAX = 60;
const DEFAULT_ADMIN_MAX = 300;
const DEFAULT_WINDOW_SECONDS = 60;

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rateLimits: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const skip = this.reflector.getAllAndOverride<boolean>(
      SKIP_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (skip) {
      return true;
    }

    const http = context.switchToHttp();
    const request = http.getRequest<RequestWithSession>();
    const response = http.getResponse<Response>();

    const explicitPolicy = this.reflector.getAllAndOverride<RateLimitPolicy>(
      RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    const session = request.authSession;
    const role = session?.user.role ?? 'user';
    const isPrivileged = role
      .split(',')
      .map((r) => r.trim())
      .some((r) => r === 'admin' || r === 'editor');

    const effectivePolicy: RateLimitPolicy = explicitPolicy ?? {
      scope: isPrivileged ? 'user' : 'ip',
      max: isPrivileged ? DEFAULT_ADMIN_MAX : DEFAULT_ANON_MAX,
      windowSeconds: DEFAULT_WINDOW_SECONDS,
    };

    const routeId = explicitPolicy
      ? `${request.method}:${context.getClass().name}.${context.getHandler().name}`
      : 'default';
    const bucketKey = this.buildBucketKey(request, routeId, effectivePolicy);

    const result = await this.rateLimits.consume({
      key: bucketKey,
      max: effectivePolicy.max,
      windowSeconds: effectivePolicy.windowSeconds,
    });

    response.setHeader('X-RateLimit-Limit', String(result.limit));
    response.setHeader('X-RateLimit-Remaining', String(result.remaining));
    response.setHeader('X-RateLimit-Reset', String(result.resetEpochSeconds));

    if (!result.allowed) {
      response.setHeader('Retry-After', String(result.retryAfterSeconds));
      throw new RateLimitExceededError(result.retryAfterSeconds);
    }

    return true;
  }

  private buildBucketKey(
    request: RequestWithSession,
    routeId: string,
    policy: RateLimitPolicy,
  ): string {
    const ip = request.ip ?? 'unknown';
    const userId = request.authSession?.user.id;

    if (policy.scope === 'product') {
      const paramKey = policy.paramName ?? 'id';
      const rawParam = request.params[paramKey];
      const targetId =
        (Array.isArray(rawParam) ? rawParam[0] : rawParam) ?? 'unknown';
      return `rl:product:${targetId}`;
    }

    if (policy.scope === 'user' && userId) {
      return `rl:user:${userId}:${routeId}`;
    }

    return `rl:ip:${ip}:${routeId}`;
  }
}
