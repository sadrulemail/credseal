import { z } from 'zod';

const flag = z.enum(['true', 'false', '1', '0']).transform((value) => value === 'true' || value === '1');

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4200),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    DATABASE_URL: z.string().optional(),
    PGLITE_DATA_DIR: z.string().default('./data/pglite'),

    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_TTL: z.string().default('8h'),
    KEY_ENCRYPTION_KEY: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/, 'must be 32 bytes, hex encoded (64 characters)'),

    PUBLIC_URL: z.url().default('http://localhost:5273'),
    CORS_ORIGINS: z.string().default('http://localhost:5273'),
    TRUST_PROXY: flag.default(false),

    ISSUER_APPROVAL_REQUIRED: flag.default(true),
    MAX_BATCH_SIZE: z.coerce.number().int().min(1).max(10_000).default(2000),
    RATE_LIMIT_VERIFY: z.coerce.number().int().min(1).default(60),
    RATE_LIMIT_LOGIN: z.coerce.number().int().min(1).default(10),
    RATE_LIMIT_REGISTER: z.coerce.number().int().min(1).default(5),
    OUTBOUND_ALLOW_PRIVATE_NETWORKS: flag.default(false),

    SEED_DEMO_DATA: flag.default(false),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && /change[-_]?me/i.test(env.JWT_SECRET)) {
      ctx.addIssue({ code: 'custom', path: ['JWT_SECRET'], message: 'still holds the example value' });
    }
    if (env.NODE_ENV === 'production' && /^0+$/.test(env.KEY_ENCRYPTION_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['KEY_ENCRYPTION_KEY'],
        message: 'still holds the example value',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

export interface Config {
  env: Env['NODE_ENV'];
  host: string;
  port: number;
  logLevel: Env['LOG_LEVEL'];
  database: { url: string | undefined; pgliteDataDir: string };
  auth: { jwtSecret: string; jwtTtl: string };
  keyEncryptionKey: Buffer;
  /** Origin people open: verification links, DIDs and status list URLs are built from it. */
  publicUrl: string;
  corsOrigins: string[];
  trustProxy: boolean;
  issuerApprovalRequired: boolean;
  maxBatchSize: number;
  /** Requests per minute per client IP (registration: per hour). */
  rateLimit: { verify: number; login: number; register: number };
  outboundAllowPrivateNetworks: boolean;
  seedDemoData: boolean;
}

/** Validates the environment once at start-up; the process refuses to start on bad configuration. */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  // Treat `KEY=` lines in .env files as "not set".
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
  const parsed = EnvSchema.safeParse(cleaned);
  if (!parsed.success) {
    throw new Error(`Invalid configuration:\n${z.prettifyError(parsed.error)}`);
  }
  const env = parsed.data;
  return {
    env: env.NODE_ENV,
    host: env.HOST,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    database: { url: env.DATABASE_URL, pgliteDataDir: env.PGLITE_DATA_DIR },
    auth: { jwtSecret: env.JWT_SECRET, jwtTtl: env.JWT_TTL },
    keyEncryptionKey: Buffer.from(env.KEY_ENCRYPTION_KEY, 'hex'),
    publicUrl: env.PUBLIC_URL.replace(/\/+$/, ''),
    corsOrigins: env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    trustProxy: env.TRUST_PROXY,
    issuerApprovalRequired: env.ISSUER_APPROVAL_REQUIRED,
    maxBatchSize: env.MAX_BATCH_SIZE,
    rateLimit: {
      verify: env.RATE_LIMIT_VERIFY,
      login: env.RATE_LIMIT_LOGIN,
      register: env.RATE_LIMIT_REGISTER,
    },
    outboundAllowPrivateNetworks: env.OUTBOUND_ALLOW_PRIVATE_NETWORKS,
    seedDemoData: env.SEED_DEMO_DATA,
  };
}
