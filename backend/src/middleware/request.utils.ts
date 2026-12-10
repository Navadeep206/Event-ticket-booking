import type { Request } from 'express';
import { UnauthorizedError, ValidationError } from './error.middleware.js';

export function requireRouteParam(req: Request, paramName: string, label: string): string {
  const value = req.params[paramName];
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ValidationError(`${label} is required`);
  }
  return value;
}

export function requireAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.userId;
}

