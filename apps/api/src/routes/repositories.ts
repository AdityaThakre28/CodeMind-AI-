import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  ImportRepositoryRequestSchema,
  type ApiEnv,
  type RepositoriesListResponse,
  type RepositoryFileDetailResponse,
  type RepositoryFilesResponse,
  type RepositoryResponse,
  type RepositoryStatusResponse,
  type TriggerIndexResponse,
} from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import {
  getRepositoryFileDetail,
  getRepositoryIndexingStatus,
  listRepositoryFiles,
  queueRepositoryIndexing,
} from '../services/indexing.js';
import {
  deleteUserRepository,
  getUserRepository,
  importUserRepository,
  listUserRepositories,
} from '../services/repositories.js';

function requireParamId(req: Request, key: string): string {
  const val = req.params[key];
  if (typeof val !== 'string' || !val) {
    throw new AppError(400, 'VALIDATION_ERROR', `Parameter ${key} is required`);
  }
  return val;
}

export function createRepositoriesRouter(env: ApiEnv): Router {
  const router = Router();

  router.get(
    '/repositories',
    async (req: Request, res: Response<RepositoriesListResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const repositories = await listUserRepositories(env, req.auth.userId, req.auth.accessToken);
        res.status(200).json({ repositories });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/repositories',
    async (req: Request, res: Response<RepositoryResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const parsed = ImportRepositoryRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Invalid repository import request');
        }
        const repository = await importUserRepository(
          env,
          req.auth.userId,
          req.auth.accessToken,
          parsed.data,
        );
        res.status(201).json({ repository });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/repositories/:id',
    async (req: Request, res: Response<RepositoryResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const id = requireParamId(req, 'id');
        const repository = await getUserRepository(env, req.auth.userId, req.auth.accessToken, id);
        res.status(200).json({ repository });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/repositories/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const id = requireParamId(req, 'id');
      await deleteUserRepository(env, req.auth.userId, req.auth.accessToken, id);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/repositories/:id/index',
    async (req: Request, res: Response<TriggerIndexResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const id = requireParamId(req, 'id');
        const job = await queueRepositoryIndexing(env, req.auth.userId, req.auth.accessToken, id);
        res.status(202).json({ job });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/repositories/:id/status',
    async (req: Request, res: Response<RepositoryStatusResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const id = requireParamId(req, 'id');
        const status = await getRepositoryIndexingStatus(
          env,
          req.auth.userId,
          req.auth.accessToken,
          id,
        );
        res.status(200).json(status);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/repositories/:id/files',
    async (req: Request, res: Response<RepositoryFilesResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const id = requireParamId(req, 'id');
        const files = await listRepositoryFiles(env, req.auth.userId, req.auth.accessToken, id);
        res.status(200).json({ files });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/repositories/:id/files/:fileId',
    async (req: Request, res: Response<RepositoryFileDetailResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const id = requireParamId(req, 'id');
        const fileId = requireParamId(req, 'fileId');
        const file = await getRepositoryFileDetail(
          env,
          req.auth.userId,
          req.auth.accessToken,
          id,
          fileId,
        );
        res.status(200).json({ file });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
