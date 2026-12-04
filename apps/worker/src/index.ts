import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { WorkerEnvSchema, parseEnv } from '@codemind/shared';
import { processNextIndexingJob } from './indexing/processor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const env = parseEnv(WorkerEnvSchema, process.env);

let running = true;
let timer: NodeJS.Timeout | undefined;

function createWorkerSupabaseClient(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

const supabase = createWorkerSupabaseClient();

async function pollOnce(): Promise<void> {
  if (!supabase) {
    return;
  }
  const processed = await processNextIndexingJob(supabase, env);
  if (processed) {
    console.info('[worker] processed indexing job');
  }
}

async function start(): Promise<void> {
  if (!supabase) {
    console.warn(
      '[worker] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing; worker will idle until configured',
    );
  }
  console.info(
    `[worker] started in ${env.NODE_ENV} mode (poll interval ${env.WORKER_POLL_INTERVAL_MS}ms)`,
  );

  const tick = async () => {
    if (!running) return;
    try {
      await pollOnce();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[worker] poll error:', message);
    }
    if (running) {
      timer = setTimeout(() => {
        void tick();
      }, env.WORKER_POLL_INTERVAL_MS);
    }
  };

  void tick();
}

function shutdown(signal: string): void {
  console.info(`[worker] received ${signal}, shutting down`);
  running = false;
  if (timer) {
    clearTimeout(timer);
  }
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

void start();
