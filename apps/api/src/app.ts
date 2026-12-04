import crypto from 'node:crypto';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { ApiEnv, ApiErrorResponse, HealthResponse } from '@codemind/shared';
import { isAppError } from './lib/errors.js';
import {
  createAuthMiddleware,
  createSupabaseTokenVerifier,
  type TokenVerifier,
} from './middleware/auth.js';
import { createGitHubCallbackRouter, createGitHubRouter } from './routes/github.js';
import { createChatRouter } from './routes/chat.js';
import { createMeRouter } from './routes/me.js';
import { createRepositoriesRouter } from './routes/repositories.js';

export interface CreateAppOptions {
  tokenVerifier?: TokenVerifier;
}

export function createApp(env: ApiEnv, options: CreateAppOptions = {}): express.Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = req.header('x-request-id') ?? crypto.randomUUID();
    res.setHeader('x-request-id', requestId);
    res.locals.requestId = requestId;
    next();
  });

  app.get('/health', (_req: Request, res: Response<HealthResponse>) => {
    res.status(200).json({
      status: 'ok',
      service: 'codemind-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.use('/api/v1', createGitHubCallbackRouter(env));

  const verifier = options.tokenVerifier ?? createSupabaseTokenVerifier(env);
  const requireAuth = createAuthMiddleware(verifier);

  app.use('/api/v1', requireAuth, createMeRouter(env));
  app.use('/api/v1', requireAuth, createGitHubRouter(env));
  app.use('/api/v1', requireAuth, createRepositoriesRouter(env));
  app.use('/api/v1', requireAuth, createChatRouter(env));

  app.use((_req: Request, res: Response<ApiErrorResponse>) => {
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
        requestId,
      },
    });
  });

  app.use((err: Error, _req: Request, res: Response<ApiErrorResponse>, _next: NextFunction) => {
    const requestId = typeof res.locals.requestId === 'string' ? res.locals.requestId : undefined;
    if (isAppError(err)) {
      res.status(err.statusCode).json({
        error: {
          code: err.code,
          message: err.message,
          requestId,
        },
      });
      return;
    }

    console.error('[api] unhandled error', { requestId, message: err.message });
    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred',
        requestId,
      },
    });
  });

  return app;
}
