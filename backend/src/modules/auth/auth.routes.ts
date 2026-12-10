import { Router, type RequestHandler } from 'express';
import { createRateLimiter } from '../../middleware/security.middleware.js';
import { validateBody } from '../../middleware/validate.middleware.js';
import {
  AuthController,
  loginBodySchema,
  registerBodySchema,
} from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRoutes(
  authService: AuthService,
  rateLimiter: RequestHandler = createRateLimiter({ windowMs: 60_000, maxRequests: 60 }),
): Router {
  const router = Router();
  const controller = new AuthController(authService);

  router.post('/register', rateLimiter, validateBody(registerBodySchema), controller.register);
  router.post('/login', rateLimiter, validateBody(loginBodySchema), controller.login);

  return router;
}
