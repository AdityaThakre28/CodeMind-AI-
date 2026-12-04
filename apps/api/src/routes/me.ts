import { Router, type NextFunction, type Request, type Response } from 'express';
import type { ApiEnv, MeResponse } from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import { createSupabaseUserClient } from '../lib/supabase.js';

interface ProfileRow {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
}

export function createMeRouter(env: ApiEnv): Router {
  const router = Router();

  router.get('/me', async (req: Request, res: Response<MeResponse>, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const supabase = createSupabaseUserClient(env, req.auth.accessToken);
      const { data, error } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url, created_at')
        .eq('id', req.auth.userId)
        .maybeSingle<ProfileRow>();

      if (error) {
        throw new AppError(500, 'DATABASE_ERROR', 'Unable to load user profile');
      }

      let profile = data;
      if (!profile) {
        const fallbackName = req.auth.email ? (req.auth.email.split('@')[0] ?? null) : null;
        const { data: created, error: insertError } = await supabase
          .from('profiles')
          .upsert(
            {
              id: req.auth.userId,
              display_name: fallbackName,
            },
            { onConflict: 'id' },
          )
          .select('id, display_name, avatar_url, created_at')
          .single<ProfileRow>();

        if (insertError || !created) {
          throw new AppError(500, 'DATABASE_ERROR', 'Unable to initialize user profile');
        }
        profile = created;
      }

      res.status(200).json({
        user: {
          id: profile.id,
          email: req.auth.email,
          displayName: profile.display_name,
          avatarUrl: profile.avatar_url,
          createdAt: profile.created_at,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
