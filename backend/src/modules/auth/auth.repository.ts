import type { PrismaClient } from '../../generated/prisma/client.js';
import { mapPrismaErrorToAppError } from '../../middleware/error.middleware.js';
import type { AuthRepository, CreateUserData, UserRecord } from './auth.types.js';

/**
 * Prisma-backed implementation of `AuthRepository`.
 */
export class PrismaAuthRepository implements AuthRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    try {
      return await this.prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
        },
      });
    } catch (error) {
      throw mapPrismaErrorToAppError(error);
    }
  }
}
