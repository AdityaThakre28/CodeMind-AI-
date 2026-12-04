import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ApiEnv } from '@codemind/shared';
import { AppError } from './errors.js';

function requireSupabaseBase(env: ApiEnv): { url: string; anonKey: string } {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new AppError(
      503,
      'CONFIG_MISSING',
      'Supabase authentication is not configured on the server',
    );
  }
  return { url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY };
}

export function createSupabaseAuthClient(env: ApiEnv): SupabaseClient {
  const { url, anonKey } = requireSupabaseBase(env);
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createSupabaseUserClient(env: ApiEnv, accessToken: string): SupabaseClient {
  const { url, anonKey } = requireSupabaseBase(env);
  return createClient(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export function createSupabaseAdminClient(env: ApiEnv): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new AppError(
      503,
      'CONFIG_MISSING',
      'SUPABASE_SERVICE_ROLE_KEY is required for this server operation',
    );
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
