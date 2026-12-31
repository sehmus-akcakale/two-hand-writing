import { readFileSync } from 'node:fs';
import { z } from 'zod';

/**
 * Settings from the environment, checked once at startup. The full list with
 * meanings is in docs/configuration.md. Any setting can be given as NAME_FILE,
 * the path of a file that holds the value, which is how secrets are mounted.
 */

export class ConfigError extends Error {
  constructor(problems: readonly string[]) {
    super(`Invalid configuration:\n${problems.map((problem) => `- ${problem}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

type Environment = Readonly<Record<string, string | undefined>>;

const port = z.coerce.number('must be a number').int().min(1).max(65_535);
const required = z.string('is required').min(1);

const origin = required.transform((value, context) => {
  const url = URL.canParse(value) ? new URL(value) : null;
  const isWeb = url?.protocol === 'https:' || url?.protocol === 'http:';
  if (!url || !isWeb || url.href !== `${url.origin}/`) {
    context.addIssue('must be an origin such as https://example.org, without a path');
    return z.NEVER;
  }
  return url.origin;
});

const ticketSecrets = required
  .transform((value) => value.split(',').map((secret) => secret.trim()))
  .refine((secrets) => secrets.every((secret) => secret.length >= 32), {
    error: 'every secret needs at least 32 characters',
  });

const databaseSettings = {
  DATABASE_HOST: required,
  DATABASE_PORT: port.default(5432),
  DATABASE_NAME: z.string().default('thw'),
  DATABASE_PASSWORD: required,
};

const apiSettings = {
  ...databaseSettings,
  PORT: port.default(4000),
  HOST: z.string().default('0.0.0.0'),
  METRICS_PORT: port.default(9464),
  PUBLIC_ORIGIN: origin,
  DATABASE_USER: z.string().default('thw_app'),
  DATABASE_POOL_MAX: z.coerce.number('must be a number').int().min(1).max(200).default(10),
  VALKEY_URL: z.url({ protocol: /^rediss?$/, error: 'must be a redis:// URL' }).optional(),
  TICKET_SECRETS: ticketSecrets,
  TRUSTED_PROXY_HOPS: z.coerce.number('must be a number').int().min(0).max(5).default(1),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_VERSION: z
    .string()
    .regex(/^[\w.+-]{1,64}$/, 'may only contain letters, digits and . _ + -')
    .default('dev'),
};

const migrateSettings = {
  ...databaseSettings,
  DATABASE_USER: z.string().default('thw_owner'),
  APP_DATABASE_PASSWORD: required.regex(/^[\x21-\x7e]+$/, 'must be printable ASCII without spaces'),
  CATALOG_PATH: z.string().optional(),
  GIT_COMMIT: z.string().max(64).optional(),
};

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export interface ApiConfig {
  port: number;
  host: string;
  metricsPort: number;
  publicOrigin: string;
  database: DatabaseConfig;
  databasePoolMax: number;
  valkeyUrl: string | null;
  /** The first one signs, all of them verify. */
  ticketSecrets: readonly string[];
  trustedProxyHops: number;
  logLevel: string;
  version: string;
}

export interface MigrateConfig {
  database: DatabaseConfig;
  appPassword: string;
  catalogPath: string | null;
  gitCommit: string | null;
}

export function loadApiConfig(env: Environment): ApiConfig {
  const settings = readSettings(env, apiSettings);
  return {
    port: settings.PORT,
    host: settings.HOST,
    metricsPort: settings.METRICS_PORT,
    publicOrigin: settings.PUBLIC_ORIGIN,
    database: databaseConfig(settings),
    databasePoolMax: settings.DATABASE_POOL_MAX,
    valkeyUrl: settings.VALKEY_URL ?? null,
    ticketSecrets: settings.TICKET_SECRETS,
    trustedProxyHops: settings.TRUSTED_PROXY_HOPS,
    logLevel: settings.LOG_LEVEL,
    version: settings.APP_VERSION,
  };
}

export function loadMigrateConfig(env: Environment): MigrateConfig {
  const settings = readSettings(env, migrateSettings);
  return {
    database: databaseConfig(settings),
    appPassword: settings.APP_DATABASE_PASSWORD,
    catalogPath: settings.CATALOG_PATH ?? null,
    gitCommit: settings.GIT_COMMIT ?? null,
  };
}

function databaseConfig(settings: {
  DATABASE_HOST: string;
  DATABASE_PORT: number;
  DATABASE_NAME: string;
  DATABASE_USER: string;
  DATABASE_PASSWORD: string;
}): DatabaseConfig {
  return {
    host: settings.DATABASE_HOST,
    port: settings.DATABASE_PORT,
    database: settings.DATABASE_NAME,
    user: settings.DATABASE_USER,
    password: settings.DATABASE_PASSWORD,
  };
}

/** Problems name the setting and the rule, never the value: it may be a secret. */
function readSettings<Shape extends z.ZodRawShape>(
  env: Environment,
  shape: Shape,
): z.output<z.ZodObject<Shape>> {
  const problems: string[] = [];
  const values: Record<string, string> = {};

  for (const name of Object.keys(shape)) {
    // Compose passes unset variables as empty strings.
    const direct = env[name] || undefined;
    const file = env[`${name}_FILE`] || undefined;
    if (direct !== undefined && file !== undefined) {
      problems.push(`${name}: set either ${name} or ${name}_FILE, not both`);
    } else if (file !== undefined) {
      try {
        values[name] = readFileSync(file, 'utf8').replace(/\r?\n$/, '');
      } catch {
        problems.push(`${name}_FILE: the file can't be read`);
      }
    } else if (direct !== undefined) {
      values[name] = direct;
    }
  }

  const result = z.object(shape).safeParse(values);
  if (result.success && problems.length === 0) return result.data;

  for (const issue of result.error?.issues ?? []) {
    const name = String(issue.path[0]);
    if (!problems.some((problem) => problem.startsWith(name))) {
      problems.push(`${name}: ${issue.message}`);
    }
  }
  throw new ConfigError(problems);
}
