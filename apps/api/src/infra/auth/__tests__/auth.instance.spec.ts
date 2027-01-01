import { MongoClient } from 'mongodb';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthInstance } from '../auth.instance.js';
import { validateEnv } from '../../env.js';

const authMocks = vi.hoisted(() => ({
  betterAuth: vi.fn((options: unknown) => ({ options })),
  mongodbAdapter: vi.fn(() => ({})),
}));

vi.mock('better-auth', () => ({
  betterAuth: authMocks.betterAuth,
}));

vi.mock('better-auth/adapters/mongodb', () => ({
  mongodbAdapter: authMocks.mongodbAdapter,
}));

const mongoClient = new MongoClient(
  'mongodb://localhost:27017/buywise-auth-test',
);

afterAll(async () => {
  await mongoClient.close();
});

describe('createAuthInstance', () => {
  beforeEach(() => {
    authMocks.betterAuth.mockClear();
    authMocks.mongodbAdapter.mockClear();
  });

  it('configures Google with the server credentials', () => {
    const auth = createAuthInstance(
      mongoClient,
      validateEnv({
        NODE_ENV: 'test',
        GOOGLE_CLIENT_ID: 'google-client-id',
        GOOGLE_CLIENT_SECRET: 'google-client-secret',
      }),
    );

    expect(auth.options.socialProviders?.google).toEqual({
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
    });
    expect(auth.options.account?.encryptOAuthTokens).toBe(true);
    expect(auth.options.account?.accountLinking).toEqual({
      enabled: true,
      requireLocalEmailVerified: true,
    });
  });

  it('keeps Google disabled in tests without credentials', () => {
    const auth = createAuthInstance(
      mongoClient,
      validateEnv({ NODE_ENV: 'test' }),
    );

    expect(auth.options.socialProviders).toBeUndefined();
  });
});
