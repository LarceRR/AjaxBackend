export type NodeEnvironment = 'development' | 'test' | 'production';

export interface ApplicationConfig {
  nodeEnv: NodeEnvironment;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  logLevel: string;
}

export interface DatabaseConfig {
  uri: string;
  dbName: string;
}

export interface StorageConfig {
  provider: 'disabled' | 'r2';
  accountId?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  bucketName?: string;
}

export interface AuthConfig {
  registrationEnabled: boolean;
  jwtSecretBase64: string;
  jwtIssuer: string;
  jwtAudience: string;
  accessTokenTtlSeconds: number;
  sessionIdleTtlDays: number;
  sessionAbsoluteTtlDays: number;
  refreshTokenTtlDays: number;
  argon2MemoryKiB: number;
  argon2TimeCost: number;
  argon2Parallelism: number;
  idempotencyEncryptionKeyBase64: string;
  idempotencyWindowSeconds: number;
  loginRateLimit: number;
  registerRateLimit: number;
  refreshRateLimit: number;
}
