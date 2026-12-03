import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    API_PREFIX: z
      .string()
      .default('api/v1')
      .transform((value) => value.replace(/^\/+|\/+$/g, '')),
    CORS_ORIGINS: z.string().default(''),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'log', 'debug', 'verbose'])
      .default('log'),
    MONGODB_URI: z.string().trim().min(1),
    MONGODB_DB_NAME: z.string().trim().min(1).default('ajax'),
    STORAGE_PROVIDER: z.enum(['disabled', 'r2']).default('disabled'),
    R2_ACCOUNT_ID: z.string().trim().optional(),
    R2_ACCESS_KEY_ID: z.string().trim().optional(),
    R2_SECRET_ACCESS_KEY: z.string().trim().optional(),
    R2_BUCKET_NAME: z.string().trim().optional(),
    AUTH_REGISTRATION_ENABLED: z.enum(['true', 'false']).optional(),
    AUTH_JWT_SECRET_BASE64: z.string().trim().min(1),
    AUTH_JWT_ISSUER: z.string().trim().min(1).default('ajax-backend'),
    AUTH_JWT_AUDIENCE: z.string().trim().min(1).default('ajax-mobile'),
    AUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(600),
    AUTH_SESSION_IDLE_TTL_DAYS: z.coerce.number().int().positive().default(30),
    AUTH_SESSION_ABSOLUTE_TTL_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(90),
    AUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    AUTH_ARGON2_MEMORY_KIB: z.coerce.number().int().min(19456).default(19456),
    AUTH_ARGON2_TIME_COST: z.coerce.number().int().min(2).default(2),
    AUTH_ARGON2_PARALLELISM: z.coerce.number().int().min(1).default(1),
    AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64: z.string().trim().min(1),
    AUTH_IDEMPOTENCY_WINDOW_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(300),
    AUTH_LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
    AUTH_REGISTER_RATE_LIMIT: z.coerce.number().int().positive().default(5),
    AUTH_REFRESH_RATE_LIMIT: z.coerce.number().int().positive().default(20),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production') {
      if (env.AUTH_REGISTRATION_ENABLED === undefined) {
        context.addIssue({
          code: 'custom',
          path: ['AUTH_REGISTRATION_ENABLED'],
          message:
            'AUTH_REGISTRATION_ENABLED must be explicitly set in production',
        });
      }
    }
    for (const [key, value, bytes] of [
      ['AUTH_JWT_SECRET_BASE64', env.AUTH_JWT_SECRET_BASE64, 32],
      [
        'AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64',
        env.AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64,
        32,
      ],
    ] as const) {
      if (value) {
        try {
          const decoded = Buffer.from(value, 'base64');
          if (
            decoded.length < bytes ||
            decoded.toString('base64').replace(/=+$/, '') !==
              value.replace(/=+$/, '')
          ) {
            context.addIssue({
              code: 'custom',
              path: [key],
              message: `${key} must be valid Base64 encoding of at least ${bytes} bytes`,
            });
          }
        } catch {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} must be valid Base64`,
          });
        }
      }
    }
    if (env.NODE_ENV === 'production' && env.CORS_ORIGINS.includes('*')) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must not contain wildcard (*) in production',
      });
    }
    if (env.NODE_ENV === 'production' && env.STORAGE_PROVIDER === 'disabled') {
      context.addIssue({
        code: 'custom',
        path: ['STORAGE_PROVIDER'],
        message: 'STORAGE_PROVIDER=disabled is not allowed in production',
      });
    }

    if (env.STORAGE_PROVIDER === 'r2') {
      for (const key of [
        'R2_ACCOUNT_ID',
        'R2_ACCESS_KEY_ID',
        'R2_SECRET_ACCESS_KEY',
        'R2_BUCKET_NAME',
      ] as const) {
        if (!env[key]) {
          context.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} is required when STORAGE_PROVIDER=r2`,
          });
        }
      }
    }
  });

export type Environment = z.infer<typeof envSchema>;

export function validateEnvironment(
  config: Record<string, unknown>,
): Environment {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment configuration:\n${result.error.issues
        .map((issue) => `- ${issue.path.join('.')}: ${issue.message}`)
        .join('\n')}`,
    );
  }
  return result.data;
}
