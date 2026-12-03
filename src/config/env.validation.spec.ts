import { describe, expect, it } from 'vitest';
import { validateEnvironment } from './env.validation.js';

describe('environment validation', () => {
  const base = {
    NODE_ENV: 'development',
    MONGODB_URI: 'mongodb://localhost:27017/ajax',
    AUTH_JWT_SECRET_BASE64: Buffer.alloc(32, 1).toString('base64'),
    AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64: Buffer.alloc(32, 2).toString(
      'base64',
    ),
  };

  it('loads development defaults', () => {
    const env = validateEnvironment(base);
    expect(env.PORT).toBe(3000);
    expect(env.API_PREFIX).toBe('api/v1');
    expect(env.STORAGE_PROVIDER).toBe('disabled');
  });

  it('rejects disabled R2 in production', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        NODE_ENV: 'production',
        STORAGE_PROVIDER: 'disabled',
      }),
    ).toThrow('STORAGE_PROVIDER=disabled');
  });

  it('requires R2 credentials when R2 is enabled', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        STORAGE_PROVIDER: 'r2',
      }),
    ).toThrow('R2_ACCOUNT_ID');
  });

  it('rejects empty or undersized auth secrets in every environment', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        AUTH_JWT_SECRET_BASE64: '',
      }),
    ).toThrow('AUTH_JWT_SECRET_BASE64');

    expect(() =>
      validateEnvironment({
        ...base,
        AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64: Buffer.alloc(16, 3).toString(
          'base64',
        ),
      }),
    ).toThrow('AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64');
  });

  it('requires separate auth secrets in production', () => {
    expect(() =>
      validateEnvironment({
        ...base,
        NODE_ENV: 'production',
        STORAGE_PROVIDER: 'r2',
        R2_ACCOUNT_ID: 'account',
        R2_ACCESS_KEY_ID: 'key',
        R2_SECRET_ACCESS_KEY: 'secret',
        R2_BUCKET_NAME: 'bucket',
      }),
    ).toThrow('AUTH_REGISTRATION_ENABLED');
  });
});
