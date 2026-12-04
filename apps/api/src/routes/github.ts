import { Router, type NextFunction, type Request, type Response } from 'express';
import type {
  ApiEnv,
  GitHubConnectionStatus,
  GitHubConnectResponse,
  GitHubRepositoriesResponse,
} from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import {
  buildGitHubAuthorizeUrl,
  disconnectGitHub,
  getGitHubConnectionStatus,
  handleGitHubCallback,
  listAccessibleGitHubRepositories,
} from '../services/github.js';
import { listUserRepositories } from '../services/repositories.js';

export function createGitHubCallbackRouter(env: ApiEnv): Router {
  const router = Router();

  router.get('/github/callback', async (req: Request, res: Response) => {
    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const oauthError = typeof req.query.error === 'string' ? req.query.error : '';

    if (oauthError) {
      res.redirect(
        `${env.WEB_ORIGIN}/settings?github=error&reason=${encodeURIComponent(oauthError)}`,
      );
      return;
    }

    if (!code || !state) {
      res.redirect(`${env.WEB_ORIGIN}/settings?github=error&reason=missing_params`);
      return;
    }

    try {
      await handleGitHubCallback(env, code, state);
      res.redirect(`${env.WEB_ORIGIN}/workspace?github=connected`);
    } catch (err) {
      const codeParam = err instanceof AppError ? err.code : 'callback_failed';
      res.redirect(
        `${env.WEB_ORIGIN}/settings?github=error&reason=${encodeURIComponent(codeParam)}`,
      );
    }
  });

  return router;
}

export function createGitHubRouter(env: ApiEnv): Router {
  const router = Router();

  router.get(
    '/github/connect',
    (req: Request, res: Response<GitHubConnectResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const authorizeUrl = buildGitHubAuthorizeUrl(env, req.auth.userId);
        res.status(200).json({ authorizeUrl });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/github/connection',
    async (req: Request, res: Response<GitHubConnectionStatus>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const status = await getGitHubConnectionStatus(env, req.auth.userId);
        res.status(200).json(status);
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/github/connection', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      await disconnectGitHub(env, req.auth.userId);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.get(
    '/github/repositories',
    async (req: Request, res: Response<GitHubRepositoriesResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const existingRepos = await listUserRepositories(
          env,
          req.auth.userId,
          req.auth.accessToken,
        );
        const importedIds = new Set(existingRepos.map((r) => r.providerRepoId));
        const repositories = await listAccessibleGitHubRepositories(
          env,
          req.auth.userId,
          importedIds,
        );
        res.status(200).json({ repositories });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
