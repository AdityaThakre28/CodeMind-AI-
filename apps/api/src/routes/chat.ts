import { Router, type NextFunction, type Request, type Response } from 'express';
import {
  ChatRequestSchema,
  type ApiEnv,
  type ChatResponse,
  type ConversationMessagesResponse,
  type ConversationsListResponse,
} from '@codemind/shared';
import { AppError } from '../lib/errors.js';
import {
  askRepositoryQuestion,
  getConversationMessages,
  listRepositoryConversations,
} from '../services/chat.js';

export function createChatRouter(env: ApiEnv): Router {
  const router = Router();

  router.post(
    '/repositories/:id/chat',
    async (req: Request, res: Response<ChatResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const repositoryId = req.params.id;
        if (typeof repositoryId !== 'string' || !repositoryId) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Repository ID is required');
        }
        const parsed = ChatRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Question is required (max 4000 chars)');
        }

        const result = await askRepositoryQuestion(
          env,
          req.auth.userId,
          req.auth.accessToken,
          repositoryId,
          parsed.data.question,
          parsed.data.conversationId,
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/repositories/:id/conversations',
    async (req: Request, res: Response<ConversationsListResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const repositoryId = req.params.id;
        if (typeof repositoryId !== 'string' || !repositoryId) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Repository ID is required');
        }
        const conversations = await listRepositoryConversations(
          env,
          req.auth.userId,
          req.auth.accessToken,
          repositoryId,
        );
        res.status(200).json({ conversations });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/conversations/:id/messages',
    async (req: Request, res: Response<ConversationMessagesResponse>, next: NextFunction) => {
      try {
        if (!req.auth) {
          throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
        }
        const conversationId = req.params.id;
        if (typeof conversationId !== 'string' || !conversationId) {
          throw new AppError(400, 'VALIDATION_ERROR', 'Conversation ID is required');
        }
        const result = await getConversationMessages(
          env,
          req.auth.userId,
          req.auth.accessToken,
          conversationId,
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
