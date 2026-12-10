import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { Prisma } from '../../generated/prisma/client.js';
import { createRequireAuth, requireAdmin } from '../../middleware/auth.middleware.js';
import {
  errorMiddleware,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import {
  requireAuthenticatedUserId,
  requireRouteParam,
} from '../../middleware/request.utils.js';
import {
  getValidatedBody,
  getValidatedQuery,
  validateBody,
  validateQuery,
} from '../../middleware/validate.middleware.js';
import { JwtTokenService } from '../../modules/auth/token.js';

function createMockResponse() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return {
    res: { status } as unknown as Response,
    status,
    json,
  };
}

describe('Auth & Role Guard Middleware (TDD unit tests)', () => {
  const secret = 'middleware-test-jwt-secret-32-chars-min';
  let currentTimeSeconds = 1_700_000_000;

  const tokenService = new JwtTokenService({
    secret,
    expiresInSeconds: 60,
    now: () => currentTimeSeconds,
  });

  const requireAuth = createRequireAuth(tokenService);

  describe('requireAuth', () => {
    it('rejects requests without Authorization header', () => {
      const req = { headers: {} } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAuth(req, res, next);

      const err = vi.mocked(next).mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
    });

    it('rejects non-Bearer or malformed Authorization headers', () => {
      const { res } = createMockResponse();

      for (const header of ['Basic abc123', 'Bearer', 'Bearer   ', 'Bearer a b']) {
        const req = { headers: { authorization: header } } as Request;
        const next = vi.fn() as unknown as NextFunction;

        requireAuth(req, res, next);

        const err = vi.mocked(next).mock.calls[0]?.[0];
        expect(err).toBeInstanceOf(UnauthorizedError);
      }
    });

    it('rejects invalid or tampered tokens', () => {
      const req = { headers: { authorization: 'Bearer invalid.jwt.token' } } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAuth(req, res, next);

      const err = vi.mocked(next).mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
    });

    it('rejects expired tokens deterministically using injected clock', () => {
      currentTimeSeconds = 1_700_000_000;
      const token = tokenService.signToken({
        userId: 'user-42',
        email: 'user@example.com',
        role: 'USER',
      });

      // Advance clock past 60s TTL
      currentTimeSeconds = 1_700_000_065;

      const req = { headers: { authorization: `Bearer ${token}` } } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAuth(req, res, next);

      const err = vi.mocked(next).mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
    });

    it('attaches authenticated user context to req.user for valid Bearer token', () => {
      currentTimeSeconds = 1_700_000_000;
      const token = tokenService.signToken({
        userId: 'user-99',
        email: 'admin@example.com',
        role: 'ADMIN',
      });

      const req = { headers: { authorization: `Bearer ${token}` } } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAuth(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(req.user).toEqual({
        userId: 'user-99',
        email: 'admin@example.com',
        role: 'ADMIN',
      });
    });
  });

  describe('requireAdmin', () => {
    it('rejects unauthenticated requests with UnauthorizedError', () => {
      const req = {} as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAdmin(req, res, next);

      const err = vi.mocked(next).mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(UnauthorizedError);
    });

    it('rejects USER role with ForbiddenError', () => {
      const req = {
        user: { userId: 'u1', email: 'u@example.com', role: 'USER' },
      } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAdmin(req, res, next);

      const err = vi.mocked(next).mock.calls[0]?.[0];
      expect(err).toBeInstanceOf(ForbiddenError);
    });

    it('allows ADMIN role to proceed', () => {
      const req = {
        user: { userId: 'a1', email: 'admin@example.com', role: 'ADMIN' },
      } as Request;
      const { res } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      requireAdmin(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });
  });

  describe('errorMiddleware', () => {
    it('serializes AppError instances with their HTTP status code and structured body', () => {
      const req = {} as Request;
      const { res, status, json } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      errorMiddleware(new ForbiddenError('Admin access required'), req, res, next);

      expect(status).toHaveBeenCalledWith(403);
      expect(json).toHaveBeenCalledWith({
        error: {
          code: 'FORBIDDEN',
          message: 'Admin access required',
        },
      });
    });

    it('masks unexpected errors as 500 Internal Server Error', () => {
      const req = {} as Request;
      const { res, status, json } = createMockResponse();
      const next = vi.fn() as unknown as NextFunction;

      errorMiddleware(new Error('Database connection leaked'), req, res, next);

      expect(status).toHaveBeenCalledWith(500);
      expect(json).toHaveBeenCalledWith({
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
      });
    });

    it('maps Prisma P2002, P2025, and P2003 errors to 409 and 404 JSON responses', () => {
      const req = {} as Request;
      const next = vi.fn() as unknown as NextFunction;

      const p2002Email = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['email'] },
      });
      const res1 = createMockResponse();
      errorMiddleware(p2002Email, req, res1.res, next);
      expect(res1.status).toHaveBeenCalledWith(409);
      expect(res1.json).toHaveBeenCalledWith({
        error: {
          code: 'CONFLICT',
          message: 'An account with this email already exists',
        },
      });

      const p2002EventCode = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['event_code'] },
      });
      const res2 = createMockResponse();
      errorMiddleware(p2002EventCode, req, res2.res, next);
      expect(res2.status).toHaveBeenCalledWith(409);
      expect(res2.json).toHaveBeenCalledWith({
        error: {
          code: 'CONFLICT',
          message: 'An event with this event code already exists',
        },
      });

      const p2025 = new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '7.10.1',
      });
      const res3 = createMockResponse();
      errorMiddleware(p2025, req, res3.res, next);
      expect(res3.status).toHaveBeenCalledWith(404);
      expect(res3.json).toHaveBeenCalledWith({
        error: {
          code: 'NOT_FOUND',
          message: 'Requested resource was not found',
        },
      });

      const p2003 = new Prisma.PrismaClientKnownRequestError('FK constraint', {
        code: 'P2003',
        clientVersion: '7.10.1',
      });
      const res4 = createMockResponse();
      errorMiddleware(p2003, req, res4.res, next);
      expect(res4.status).toHaveBeenCalledWith(409);
    });
  });

  describe('request.utils & JWT claim validation', () => {
    it('validates route params and authenticated user context in request.utils', () => {
      expect(() =>
        requireRouteParam({ params: {} } as unknown as Request, 'id', 'Event ID'),
      ).toThrow(ValidationError);

      expect(
        requireRouteParam({ params: { id: 'evt-1' } } as unknown as Request, 'id', 'Event ID'),
      ).toBe('evt-1');

      expect(() => requireAuthenticatedUserId({} as Request)).toThrow(UnauthorizedError);
      expect(
        requireAuthenticatedUserId({
          user: { userId: 'u1', email: 'u@example.com', role: 'USER' },
        } as Request),
      ).toBe('u1');
    });

    it('rejects JWT tokens missing required sub/email/role claims', () => {
      const malformedToken = jwt.sign({ sub: 'u1', email: 'u@example.com' }, secret, {
        algorithm: 'HS256',
      });

      expect(() => tokenService.verifyToken(malformedToken)).toThrow(UnauthorizedError);
    });

    it('validates req.body and req.query in validateBody / validateQuery middleware', () => {
      const bodySchema = z.object({ tickets: z.number().int().min(1) });
      const querySchema = z.object({ category: z.string().min(1) });

      const bodyMiddleware = validateBody(bodySchema);
      const queryMiddleware = validateQuery(querySchema);

      const okRes = { locals: {} } as unknown as Response;
      const nextOk = vi.fn() as unknown as NextFunction;
      bodyMiddleware({ body: { tickets: 2 } } as Request, okRes, nextOk);
      expect(nextOk).toHaveBeenCalledWith();
      expect(getValidatedBody<{ tickets: number }>(okRes)).toEqual({ tickets: 2 });

      const badRes = { locals: {} } as unknown as Response;
      const nextBad = vi.fn() as unknown as NextFunction;
      bodyMiddleware({ body: { tickets: 'bad' } } as Request, badRes, nextBad);
      expect(vi.mocked(nextBad).mock.calls[0]?.[0]).toBeInstanceOf(z.ZodError);

      const queryRes = { locals: {} } as unknown as Response;
      const nextQuery = vi.fn() as unknown as NextFunction;
      queryMiddleware({ query: { category: 'Concert' } } as unknown as Request, queryRes, nextQuery);
      expect(nextQuery).toHaveBeenCalledWith();
      expect(getValidatedQuery<{ category: string }>(queryRes)).toEqual({ category: 'Concert' });

      const badQueryRes = { locals: {} } as unknown as Response;
      const nextBadQuery = vi.fn() as unknown as NextFunction;
      queryMiddleware({ query: {} } as unknown as Request, badQueryRes, nextBadQuery);
      expect(vi.mocked(nextBadQuery).mock.calls[0]?.[0]).toBeInstanceOf(z.ZodError);
    });
  });
});

