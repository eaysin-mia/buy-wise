import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { ApiEnv } from '../../env.js';
import { InternalSecretGuard } from '../internal-secret.guard.js';

function createContext(
  headers: Record<string, string | undefined>,
): ExecutionContext {
  const httpContext = {
    getRequest: () => ({ headers }),
    getResponse: () => ({}),
    getNext: () => ({}),
  };
  return {
    getClass: () => InternalSecretGuard,
    getHandler: () => () => undefined,
    getArgs: () => [],
    getArgByIndex: () => undefined,
    switchToRpc: () => {
      throw new Error('Not implemented');
    },
    switchToWs: () => {
      throw new Error('Not implemented');
    },
    getType: () => 'http',
    switchToHttp: () => httpContext,
  } as ExecutionContext;
}

function createGuard(secret?: string): InternalSecretGuard {
  const config = new ConfigService<ApiEnv, true>({
    INTERNAL_JOB_SECRET: secret,
  });
  return new InternalSecretGuard(config);
}

describe('InternalSecretGuard', () => {
  it('throws UnauthorizedException when x-internal-secret is missing', () => {
    const guard = createGuard('super-secret-value');
    expect(() => guard.canActivate(createContext({}))).toThrow(
      UnauthorizedException,
    );
  });

  it('throws ForbiddenException when secret is mismatched', () => {
    const guard = createGuard('super-secret-value');
    expect(() =>
      guard.canActivate(createContext({ 'x-internal-secret': 'wrong' })),
    ).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when INTERNAL_JOB_SECRET is not configured', () => {
    const guard = createGuard(undefined);
    expect(() =>
      guard.canActivate(createContext({ 'x-internal-secret': 'anything' })),
    ).toThrow(ForbiddenException);
  });

  it('returns true when x-internal-secret matches', () => {
    const guard = createGuard('super-secret-value');
    expect(
      guard.canActivate(
        createContext({ 'x-internal-secret': 'super-secret-value' }),
      ),
    ).toBe(true);
  });

  it('returns true when Authorization Bearer matches', () => {
    const guard = createGuard('super-secret-value');
    expect(
      guard.canActivate(
        createContext({ authorization: 'Bearer super-secret-value' }),
      ),
    ).toBe(true);
  });

  it('rejects an invalid Authorization Bearer credential', () => {
    const guard = createGuard('super-secret-value');
    expect(() =>
      guard.canActivate(createContext({ authorization: 'Bearer wrong' })),
    ).toThrow(ForbiddenException);
  });
});
