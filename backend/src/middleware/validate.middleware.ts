import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodType } from 'zod';

declare global {
  namespace Express {
    interface Locals {
      validatedBody?: unknown;
      validatedQuery?: unknown;
    }
  }
}

/**
 * Validates `req.body` against a Zod schema and stores the typed result on
 * `res.locals.validatedBody`, forwarding `ZodError` to `errorMiddleware`.
 */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.locals.validatedBody = schema.parse(req.body);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Validates `req.query` against a Zod schema and stores the typed result on
 * `res.locals.validatedQuery`, forwarding `ZodError` to `errorMiddleware`.
 */
export function validateQuery<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.locals.validatedQuery = schema.parse(req.query);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getValidatedBody<T>(res: Response): T {
  return res.locals.validatedBody as T;
}

export function getValidatedQuery<T>(res: Response): T {
  return res.locals.validatedQuery as T;
}

