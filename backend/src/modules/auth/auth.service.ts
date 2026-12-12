import { z } from 'zod';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import type {
  AuthRepository,
  AuthResult,
  LoginInput,
  PasswordHasher,
  RegisterInput,
  SafeUser,
  TokenService,
  UserRecord,
} from './auth.types.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name is too long'),
  email: z.string().trim().toLowerCase().email('A valid email address is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password is too long')
    .refine((value) => value.trim().length > 0, 'Password cannot be blank'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('A valid email address is required'),
  password: z
    .string()
    .min(1, 'Password is required')
    .refine((value) => value.trim().length > 0, 'Password is required'),
});

function toSafeUser(user: UserRecord | SafeUser): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Core authentication service coordinating registration, credential verification,
 * password hashing, and JWT issuance.
 */
export class AuthService {
  private readonly authRepository: AuthRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly tokenService: TokenService;

  constructor(
    authRepository: AuthRepository,
    passwordHasher: PasswordHasher,
    tokenService: TokenService,
  ) {
    this.authRepository = authRepository;
    this.passwordHasher = passwordHasher;
    this.tokenService = tokenService;
  }

  private buildAuthResult(user: UserRecord | SafeUser): AuthResult {
    const token = this.tokenService.signToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      user: toSafeUser(user),
      token,
    };
  }

  async register(input: RegisterInput): Promise<AuthResult> {
    // Guard against privilege escalation if an untyped caller attempts to pass a role field.
    const roleEntry = Object.entries(input).find(([key]) => key === 'role');
    const rawRole: unknown = roleEntry?.[1];
    if (rawRole === 'ADMIN') {
      throw new ForbiddenError('Cannot self-assign privileged roles during registration');
    }
    if (rawRole !== undefined && rawRole !== 'USER') {
      throw new ValidationError('Invalid role specified');
    }

    const parsed = registerSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid registration data');
    }

    const { name, email, password } = parsed.data;

    const existingUser = await this.authRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await this.passwordHasher.hash(password);
    const createdUser = await this.authRepository.create({
      name,
      email,
      passwordHash,
      role: 'USER',
    });

    return this.buildAuthResult(createdUser);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const parsed = loginSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError(parsed.error.issues[0]?.message ?? 'Invalid login credentials');
    }

    const { email, password } = parsed.data;
    const user = await this.authRepository.findByEmail(email);

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await this.passwordHasher.compare(password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return this.buildAuthResult(user);
  }
}
