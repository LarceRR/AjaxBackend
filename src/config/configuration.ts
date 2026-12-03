import { registerAs } from '@nestjs/config';
import type {
  ApplicationConfig,
  AuthConfig,
  DatabaseConfig,
  StorageConfig,
} from './configuration.types.js';

export const applicationConfig = registerAs(
  'application',
  (): ApplicationConfig => ({
    nodeEnv: process.env.NODE_ENV as ApplicationConfig['nodeEnv'],
    port: Number(process.env.PORT ?? 3000),
    apiPrefix: (process.env.API_PREFIX ?? 'api/v1').replace(/^\/+|\/+$/g, ''),
    corsOrigins: (process.env.CORS_ORIGINS ?? '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    logLevel: process.env.LOG_LEVEL ?? 'log',
  }),
);

export const databaseConfig = registerAs('database', (): DatabaseConfig => ({
  uri: process.env.MONGODB_URI!,
  dbName: process.env.MONGODB_DB_NAME ?? 'ajax',
}));

export const storageConfig = registerAs('storage', (): StorageConfig => ({
  provider: (process.env.STORAGE_PROVIDER ??
    'disabled') as StorageConfig['provider'],
  accountId: process.env.R2_ACCOUNT_ID,
  accessKeyId: process.env.R2_ACCESS_KEY_ID,
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  bucketName: process.env.R2_BUCKET_NAME,
}));

export const authConfig = registerAs('auth', (): AuthConfig => ({
  registrationEnabled:
    (process.env.AUTH_REGISTRATION_ENABLED ?? 'false').toLowerCase() === 'true',
  jwtSecretBase64: process.env.AUTH_JWT_SECRET_BASE64 ?? '',
  jwtIssuer: process.env.AUTH_JWT_ISSUER ?? 'ajax-backend',
  jwtAudience: process.env.AUTH_JWT_AUDIENCE ?? 'ajax-mobile',
  accessTokenTtlSeconds: Number(
    process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS ?? 600,
  ),
  sessionIdleTtlDays: Number(process.env.AUTH_SESSION_IDLE_TTL_DAYS ?? 30),
  sessionAbsoluteTtlDays: Number(
    process.env.AUTH_SESSION_ABSOLUTE_TTL_DAYS ?? 90,
  ),
  refreshTokenTtlDays: Number(process.env.AUTH_REFRESH_TOKEN_TTL_DAYS ?? 30),
  argon2MemoryKiB: Number(process.env.AUTH_ARGON2_MEMORY_KIB ?? 19456),
  argon2TimeCost: Number(process.env.AUTH_ARGON2_TIME_COST ?? 2),
  argon2Parallelism: Number(process.env.AUTH_ARGON2_PARALLELISM ?? 1),
  idempotencyEncryptionKeyBase64:
    process.env.AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64 ?? '',
  idempotencyWindowSeconds: Number(
    process.env.AUTH_IDEMPOTENCY_WINDOW_SECONDS ?? 300,
  ),
  loginRateLimit: Number(process.env.AUTH_LOGIN_RATE_LIMIT ?? 10),
  registerRateLimit: Number(process.env.AUTH_REGISTER_RATE_LIMIT ?? 5),
  refreshRateLimit: Number(process.env.AUTH_REFRESH_RATE_LIMIT ?? 20),
}));
