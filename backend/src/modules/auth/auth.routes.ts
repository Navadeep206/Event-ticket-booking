import { Router } from 'express';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();
  const controller = new AuthController(authService);

  router.post('/register', controller.register);
  router.post('/login', controller.login);

  return router;
}

