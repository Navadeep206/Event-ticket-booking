import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { describePrismaKnownError } from '../config/prisma.utils.js';

/**
 * Base operational HTTP error carrying an explicit status code and machine-readable code.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed') {
    super(400, 'VALIDATION_ERROR', message);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(409, 'CONFLICT', message);
  }
}

/**
 * Converts known Prisma request errors (`P2002`, `P2025`, `P2003`) to typed
 * domain `AppError` instances; returns unknown errors unchanged.
 */
export function mapPrismaErrorToAppError(error: unknown): unknown {
  const descriptor = describePrismaKnownError(error);
  if (!descriptor) {
    return error;
  }

  return descriptor.statusCode === 404
    ? new NotFoundError(descriptor.message)
    : new ConflictError(descriptor.message);
}

function isMalformedJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400 &&
    'body' in err
  );
}

/**
 * Fallback middleware for unmatched routes.
 */
export function notFoundMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError('Route not found'));
}

/**
 * Global Express error-handling middleware converting known operational errors,
 * Prisma constraint/not-found errors, Zod validation errors, and malformed JSON
 * errors into structured JSON responses without leaking internal stack traces.
 */
export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (isMalformedJsonError(err)) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  const normalizedError = err instanceof AppError ? err : mapPrismaErrorToAppError(err);

  if (normalizedError instanceof AppError) {
    res.status(normalizedError.statusCode).json({
      error: {
        code: normalizedError.code,
        message: normalizedError.message,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: firstIssue?.message ?? 'Invalid request payload',
      },
    });
    return;
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
