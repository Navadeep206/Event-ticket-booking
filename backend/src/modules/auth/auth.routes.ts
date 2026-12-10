import { Router } from 'express';
import { validateBody } from '../../middleware/validate.middleware.js';
import {
  AuthController,
  loginBodySchema,
  registerBodySchema,
} from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();
  const controller = new AuthController(authService);

  router.post('/register', validateBody(registerBodySchema), controller.register);
  router.post('/login', validateBody(loginBodySchema), controller.login);

  return router;
}
