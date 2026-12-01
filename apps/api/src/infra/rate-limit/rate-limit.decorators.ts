import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_KEY = 'rateLimitPolicy';
export const SKIP_RATE_LIMIT_KEY = 'skipRateLimit';

export interface RateLimitPolicy {
  scope: 'ip' | 'user' | 'product';
  max: number;
  windowSeconds: number;
  paramName?: string;
}

export const RateLimit = (policy: RateLimitPolicy) =>
  SetMetadata(RATE_LIMIT_KEY, policy);

export const SkipRateLimit = () => SetMetadata(SKIP_RATE_LIMIT_KEY, true);
