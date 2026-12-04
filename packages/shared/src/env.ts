import { z } from 'zod';

const NodeEnvSchema = z.enum(['development', 'test', 'production']).default('development');
const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']).default('info');

const OptionalNonEmptyString = z
  .string()
  .optional()
  .transform((val) => (val && val.trim().length > 0 ? val.trim() : undefined));

export const BaseServiceEnvSchema = z.object({
  NODE_ENV: NodeEnvSchema,
  LOG_LEVEL: LogLevelSchema,
});

export const ApiEnvSchema = BaseServiceEnvSchema.extend({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  WEB_ORIGIN: z.string().url().default('http://localhost:5173'),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_ANON_KEY: OptionalNonEmptyString,
  SUPABASE_SERVICE_ROLE_KEY: OptionalNonEmptyString,
  GITHUB_CLIENT_ID: OptionalNonEmptyString,
  GITHUB_CLIENT_SECRET: OptionalNonEmptyString,
  GITHUB_CALLBACK_URL: z.string().url().default('http://localhost:4000/api/v1/github/callback'),
  TOKEN_ENCRYPTION_KEY: OptionalNonEmptyString,
  LLM_PROVIDER: z.enum(['openai']).default('openai'),
  LLM_API_KEY: OptionalNonEmptyString,
  LLM_MODEL: z.string().min(1).default('gpt-4o-mini'),
  EMBEDDING_PROVIDER: z.enum(['openai']).default('openai'),
  EMBEDDING_API_KEY: OptionalNonEmptyString,
  EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
});

export type ApiEnv = z.infer<typeof ApiEnvSchema>;

export const WorkerEnvSchema = BaseServiceEnvSchema.extend({
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(500).max(60000).default(5000),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: OptionalNonEmptyString,
  TOKEN_ENCRYPTION_KEY: OptionalNonEmptyString,
  EMBEDDING_PROVIDER: z.enum(['openai']).default('openai'),
  EMBEDDING_API_KEY: OptionalNonEmptyString,
  EMBEDDING_MODEL: z.string().min(1).default('text-embedding-3-small'),
});

export type WorkerEnv = z.infer<typeof WorkerEnvSchema>;

export function parseEnv<T extends z.ZodTypeAny>(
  schema: T,
  rawEnv: Record<string, string | undefined>,
): z.infer<T> {
  const result = schema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return result.data;
}
