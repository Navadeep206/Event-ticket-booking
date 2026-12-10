import type { Request, Response } from 'express';
import { z } from 'zod';
import { getValidatedBody } from '../../middleware/validate.middleware.js';
import type { AuthService } from './auth.service.js';
import type { RegisterInput } from './auth.types.js';

export const registerBodySchema = z.object({
  name: z.string({ required_error: 'Name is required' }),
  email: z.string({ required_error: 'Email is required' }),
  password: z.string({ required_error: 'Password is required' }),
  role: z.unknown().optional(),
});

export const loginBodySchema = z.object({
  email: z.string({ required_error: 'Email is required' }),
  password: z.string({ required_error: 'Password is required' }),
});

type RegisterBody = z.infer<typeof registerBodySchema>;
type LoginBody = z.infer<typeof loginBodySchema>;

export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    this.authService = authService;
  }

  register = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<RegisterBody>(res);
    const result = await this.authService.register(body as RegisterInput);
    res.status(201).json(result);
  };

  login = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<LoginBody>(res);
    const result = await this.authService.login(body);
    res.status(200).json(result);
  };
}
