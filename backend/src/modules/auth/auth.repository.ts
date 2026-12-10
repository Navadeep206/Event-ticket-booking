import type { PrismaClient } from '../../generated/prisma/client.js';
import { mapPrismaErrorToAppError } from '../../middleware/error.middleware.js';
import type {
  AuthRepository,
  CreateUserData,
  SafeUser,
  UserRecord,
} from './auth.types.js';

const AUTH_CREDENTIALS_SELECT = {
  id: true,
  name: true,
  email: true,
  passwordHash: true,
  role: true,
  createdAt: true,
} as const;

const SAFE_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  createdAt: true,
} as const;

/**
 * Prisma-backed implementation of `AuthRepository`.
 * Uses explicit `select` projections so `passwordHash` is only loaded for
 * credential verification and never returned from `create()`.
 */
export class PrismaAuthRepository implements AuthRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: AUTH_CREDENTIALS_SELECT,
    });
  }

  async create(data: CreateUserData): Promise<SafeUser> {
    try {
      return await this.prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
        },
        select: SAFE_USER_SELECT,
      });
    } catch (error) {
      throw mapPrismaErrorToAppError(error);
    }
  }
}
