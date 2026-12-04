import type { NextFunction, Request, Response } from 'express';
import type { ApiEnv } from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import { createSupabaseAuthClient } from '../lib/supabase.js';

export interface AuthContext {
  userId: string;
  email: string | null;
  accessToken: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export interface TokenVerifier {
  verifyToken(token: string): Promise<{ userId: string; email: string | null } | null>;
}

export function createSupabaseTokenVerifier(env: ApiEnv): TokenVerifier {
  return {
    async verifyToken(token: string) {
      const supabase = createSupabaseAuthClient(env);
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        return null;
      }
      return {
        userId: data.user.id,
        email: data.user.email ?? null,
      };
    },
  };
}

export function createAuthMiddleware(verifier: TokenVerifier) {
  return async function requireAuth(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const header = req.header('authorization');
      if (!header || !header.startsWith('Bearer ')) {
        throw new AppError(401, 'UNAUTHORIZED', 'Missing or invalid authorization header');
      }

      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw new AppError(401, 'UNAUTHORIZED', 'Missing bearer token');
      }

      const verified = await verifier.verifyToken(token);
      if (!verified) {
        throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired session token');
      }

      req.auth = {
        userId: verified.userId,
        email: verified.email,
        accessToken: token,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}
