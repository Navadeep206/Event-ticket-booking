import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { TokenService } from '../modules/auth/auth.types.js';
import { JwtTokenService } from '../modules/auth/token.js';
import { ForbiddenError, UnauthorizedError } from './error.middleware.js';

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw new UnauthorizedError('Missing Authorization header');
  }

  const parts = authorizationHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    throw new UnauthorizedError('Invalid Authorization header format');
  }

  return parts[1];
}

/**
 * Factory creating JWT authentication middleware backed by the supplied `TokenService`.
 */
export function createRequireAuth(tokenService: TokenService): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const token = extractBearerToken(req.headers.authorization);
      req.user = tokenService.verifyToken(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Default JWT authentication middleware reading `JWT_SECRET` at verification time.
 */
export const requireAuth: RequestHandler = createRequireAuth(new JwtTokenService());

/**
 * Role guard ensuring the authenticated user has `ADMIN` privileges.
 */
export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new UnauthorizedError('Authentication required'));
    return;
  }

  if (req.user.role !== 'ADMIN') {
    next(new ForbiddenError('Admin access required'));
    return;
  }

  next();
}
