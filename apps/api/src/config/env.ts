import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const appVersion = z.string().regex(/^\d+\.\d+\.\d+$/, 'must use MAJOR.MINOR.PATCH');
const optionalUrl = z.union([z.literal(''), z.string().url()]);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    MOBILE_ANDROID_MINIMUM_VERSION: appVersion.default('1.1.0'),
    MOBILE_IOS_MINIMUM_VERSION: appVersion.default('1.1.0'),
    MOBILE_VERSION_ENFORCEMENT_ENABLED: booleanString,
    MOBILE_ANDROID_STORE_URL: z
      .string()
      .url()
      .default('https://play.google.com/store/apps/details?id=br.com.nivel3ti.helpdesk'),
    MOBILE_IOS_STORE_URL: optionalUrl.default(''),
    DATABASE_HOST: z.string().min(1),
    DATABASE_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
    DATABASE_NAME: z.string().min(1),
    DATABASE_USER: z.string().min(1),
    DATABASE_PASSWORD: z.string().default(''),
    DATABASE_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
    AUTH_DATABASE_HOST: z.string().min(1).optional(),
    AUTH_DATABASE_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    AUTH_DATABASE_NAME: z.string().min(1).optional(),
    AUTH_DATABASE_USER: z.string().min(1).optional(),
    AUTH_DATABASE_PASSWORD: z.string().default(''),
    AUTH_DATABASE_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(5),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRES_IN: z.string().min(2).default('15m'),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_REFRESH_EXPIRES_IN: z.string().min(2).default('30d'),
    CORS_ALLOWED_ORIGINS: z.string().default(''),
    ALLTERUS_UPLOADS_PATH: z.string().min(1),
    RD_UPLOADS_PATH: z.string().min(1).default('C:/xampp/htdocs/n3ti/uploads_rd'),
    RD_PUBLIC_BASE_URL: z.string().url().default('https://helpdesk.nivel3ti.com.br/uploads_rd'),
    MAX_UPLOAD_SIZE: z.coerce.number().int().positive().default(10_485_760),
    ALLOWED_UPLOAD_MIME_TYPES: z.string().min(1),
    ALLOWED_UPLOAD_EXTENSIONS: z.string().min(1),
    SMTP_HOST: z.string().default(''),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: booleanString,
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
    SMTP_FROM_NAME: z.string().default('Allterus'),
    SMTP_FROM_EMAIL: z.string().default(''),
    SWAGGER_ENABLED: booleanString.default('true'),
    OUTBOX_ENABLED: booleanString,
    RECURRENCE_ENABLED: booleanString,
    SCHEDULED_ACTIVATION_ENABLED: booleanString,
    AUTHZ_V2_ENABLED: booleanString,
    AUTH_MIGRATIONS_ALLOW_APPLY: booleanString,
    AUTH_BOOTSTRAP_LEGACY_USER_ID: z.coerce.number().int().positive().optional(),
    WORKER_INTERVAL_MS: z.coerce.number().int().min(5_000).default(60_000),
    BUSINESS_WRITES_ENABLED: booleanString,
    MIGRATIONS_ALLOW_APPLY: booleanString,
  })
  .superRefine((env, context) => {
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT refresh secret must differ from access secret',
      });
    }
    if (env.AUTHZ_V2_ENABLED) {
      for (const key of [
        'AUTH_DATABASE_HOST',
        'AUTH_DATABASE_PORT',
        'AUTH_DATABASE_NAME',
        'AUTH_DATABASE_USER',
      ] as const) {
        if (env[key] === undefined) {
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: [key],
            message: `${key} is required when AUTHZ_V2_ENABLED=true`,
          });
        }
      }
      if (env.NODE_ENV === 'production' && env.AUTH_DATABASE_NAME === env.DATABASE_NAME) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['AUTH_DATABASE_NAME'],
          message: 'Auth V2 must use a database separate from the legacy database',
        });
      }
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Configuração inválida:\n${issues.join('\n')}`);
  }
  return result.data;
}
