import { describe, expect, it } from 'vitest';
import { validateEnv } from '../env.js';

const productionConfig = {
  NODE_ENV: 'production',
  MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.mongodb.net/buywise',
  BETTER_AUTH_SECRET: 'auth-secret-that-is-at-least-thirty-two-characters',
  INTERNAL_JOB_SECRET: 'internal-secret-that-is-at-least-thirty-two-characters',
  VERCEL: '1',
  VERCEL_ENV: 'production',
  VERCEL_PROJECT_PRODUCTION_URL: 'buy-wise.vercel.app',
};

describe('validateEnv', () => {
  it('uses the Vercel production host for Better Auth and trusted origins', () => {
    const config = validateEnv(productionConfig);

    expect(config.BETTER_AUTH_URL).toBe('https://buy-wise.vercel.app');
    expect(config.WEB_ORIGIN).toBe('https://buy-wise.vercel.app');
  });

  it('uses the deployment host for preview authentication origins', () => {
    const config = validateEnv({
      ...productionConfig,
      VERCEL_ENV: 'preview',
      VERCEL_URL: 'buy-wise-git-feature.vercel.app',
    });

    expect(config.BETTER_AUTH_URL).toBe(
      'https://buy-wise-git-feature.vercel.app',
    );
    expect(config.WEB_ORIGIN).toBe('https://buy-wise-git-feature.vercel.app');
  });

  it('rejects a production deployment without a strong internal job secret', () => {
    expect(() =>
      validateEnv({ ...productionConfig, INTERNAL_JOB_SECRET: undefined }),
    ).toThrow(/INTERNAL_JOB_SECRET/);
  });

  it('rejects a local MongoDB URI in production', () => {
    expect(() =>
      validateEnv({
        ...productionConfig,
        MONGODB_URI: 'mongodb://localhost:27017/buywise',
      }),
    ).toThrow(/MONGODB_URI/);
    expect(() =>
      validateEnv({
        ...productionConfig,
        MONGODB_URI: 'mongodb://127.0.0.1:27017/buywise',
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it('rejects localhost auth origins on Vercel production without system URLs', () => {
    expect(() =>
      validateEnv({
        ...productionConfig,
        VERCEL_URL: undefined,
        VERCEL_PROJECT_PRODUCTION_URL: undefined,
      }),
    ).toThrow(/BETTER_AUTH_URL and WEB_ORIGIN/);
  });

  it('keeps localhost defaults for development', () => {
    const config = validateEnv({ NODE_ENV: 'development' });

    expect(config.BETTER_AUTH_URL).toBe('http://localhost:3000');
    expect(config.WEB_ORIGIN).toBe('http://localhost:3000');
  });
});
