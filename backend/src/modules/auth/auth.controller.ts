import type { Request, Response } from 'express';
import { z } from 'zod';
import type { AuthService } from './auth.service.js';
import type { RegisterInput } from './auth.types.js';

const registerBodySchema = z.object({
  name: z.string({ required_error: 'Name is required' }),
  email: z.string({ required_error: 'Email is required' }),
  password: z.string({ required_error: 'Password is required' }),
  role: z.unknown().optional(),
});

const loginBodySchema = z.object({
  email: z.string({ required_error: 'Email is required' }),
  password: z.string({ required_error: 'Password is required' }),
});

export class AuthController {
  private readonly authService: AuthService;

  constructor(authService: AuthService) {
    this.authService = authService;
  }

  register = async (req: Request, res: Response): Promise<void> => {
    const body = registerBodySchema.parse(req.body);
    const result = await this.authService.register(body as RegisterInput);
    res.status(201).json(result);
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = loginBodySchema.parse(req.body);
    const result = await this.authService.login(body);
    res.status(200).json(result);
  };
}

