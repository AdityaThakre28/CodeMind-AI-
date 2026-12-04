import { describe, expect, it } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { createAuthMiddleware, type TokenVerifier } from './auth.js';
import { AppError } from '../lib/errors.js';

function createMockRequest(authHeader?: string): Request {
  return {
    header: (name: string) => (name.toLowerCase() === 'authorization' ? authHeader : undefined),
  } as unknown as Request;
}

describe('requireAuth middleware', () => {
  const validVerifier: TokenVerifier = {
    async verifyToken(token: string) {
      if (token === 'valid-token') {
        return { userId: '11111111-1111-1111-1111-111111111111', email: 'dev@example.com' };
      }
      return null;
    },
  };

  it('rejects requests without an Authorization header', async () => {
    const middleware = createAuthMiddleware(validVerifier);
    let capturedErr: unknown;
    const next: NextFunction = (err?: unknown) => {
      capturedErr = err;
    };

    await middleware(createMockRequest(undefined), {} as Response, next);
    expect(capturedErr).toBeInstanceOf(AppError);
    expect((capturedErr as AppError).statusCode).toBe(401);
    expect((capturedErr as AppError).code).toBe('UNAUTHORIZED');
  });

  it('rejects requests with an invalid token', async () => {
    const middleware = createAuthMiddleware(validVerifier);
    let capturedErr: unknown;
    const next: NextFunction = (err?: unknown) => {
      capturedErr = err;
    };

    await middleware(createMockRequest('Bearer bad-token'), {} as Response, next);
    expect(capturedErr).toBeInstanceOf(AppError);
    expect((capturedErr as AppError).statusCode).toBe(401);
  });

  it('attaches auth context for a valid bearer token', async () => {
    const middleware = createAuthMiddleware(validVerifier);
    const req = createMockRequest('Bearer valid-token');
    let calledWithError: unknown;
    const next: NextFunction = (err?: unknown) => {
      calledWithError = err;
    };

    await middleware(req, {} as Response, next);
    expect(calledWithError).toBeUndefined();
    expect(req.auth).toEqual({
      userId: '11111111-1111-1111-1111-111111111111',
      email: 'dev@example.com',
      accessToken: 'valid-token',
    });
  });
});
