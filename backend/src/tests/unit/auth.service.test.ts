import { afterEach, describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import { PrismaAuthRepository } from '../../modules/auth/auth.repository.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import type {
  AuthRepository,
  CreateUserData,
  UserRecord,
} from '../../modules/auth/auth.types.js';
import { BcryptPasswordHasher } from '../../modules/auth/password.js';
import { JwtTokenService } from '../../modules/auth/token.js';

function createInMemoryAuthRepository(): AuthRepository {
  const usersByEmail = new Map<string, UserRecord>();
  let sequence = 1;

  return {
    async findByEmail(email: string): Promise<UserRecord | null> {
      return usersByEmail.get(email) ?? null;
    },
    async create(data: CreateUserData): Promise<UserRecord> {
      const user: UserRecord = {
        id: `user-${sequence++}`,
        name: data.name,
        email: data.email,
        passwordHash: data.passwordHash,
        role: data.role,
        createdAt: new Date('2026-12-10T15:00:00.000Z'),
      };
      usersByEmail.set(user.email, user);
      return user;
    },
  };
}

describe('AuthService (TDD unit tests)', () => {
  const testSecret = 'unit-test-jwt-secret-key-at-least-32-chars';

  function createSubject() {
    const repo = createInMemoryAuthRepository();
    const passwordHasher = new BcryptPasswordHasher(4);
    const tokenService = new JwtTokenService({
      secret: testSecret,
      expiresInSeconds: 3600,
    });
    const authService = new AuthService(repo, passwordHasher, tokenService);
    return { repo, passwordHasher, tokenService, authService };
  }

  describe('register', () => {
    it('trims name, normalizes email, hashes password, defaults role to USER, and returns safe user + JWT', async () => {
      const { repo, authService, tokenService } = createSubject();

      const result = await authService.register({
        name: '  Alice Johnson  ',
        email: '  Alice.Johnson@Example.COM ',
        password: 'StrongPassword123!',
      });

      expect(result.user).toEqual({
        id: 'user-1',
        name: 'Alice Johnson',
        email: 'alice.johnson@example.com',
        role: 'USER',
        createdAt: new Date('2026-12-10T15:00:00.000Z'),
      });
      expect(result.user).not.toHaveProperty('passwordHash');

      const stored = await repo.findByEmail('alice.johnson@example.com');
      expect(stored).not.toBeNull();
      expect(stored?.passwordHash).not.toBe('StrongPassword123!');
      expect(stored?.passwordHash.startsWith('$2')).toBe(true);

      const verified = tokenService.verifyToken(result.token);
      expect(verified).toEqual({
        userId: 'user-1',
        email: 'alice.johnson@example.com',
        role: 'USER',
      });
    });

    it('rejects duplicate email registration with ConflictError', async () => {
      const { authService } = createSubject();

      await authService.register({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'StrongPassword123!',
      });

      await expect(
        authService.register({
          name: 'Alice Duplicate',
          email: 'ALICE@example.com',
          password: 'AnotherPassword123!',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('prevents self-assigning ADMIN role during public registration', async () => {
      const { authService } = createSubject();

      await expect(
        authService.register({
          name: 'Mallory',
          email: 'mallory@example.com',
          password: 'StrongPassword123!',
          role: 'ADMIN',
        } as unknown as { name: string; email: string; password: string }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('rejects invalid registration input (blank name, bad email, short password)', async () => {
      const { authService } = createSubject();

      await expect(
        authService.register({
          name: '   ',
          email: 'alice@example.com',
          password: 'StrongPassword123!',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        authService.register({
          name: 'Alice',
          email: 'not-an-email',
          password: 'StrongPassword123!',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        authService.register({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'short',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        authService.register({
          name: 'Alice',
          email: 'alice@example.com',
          password: '        ',
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('login', () => {
    it('returns safe user and valid JWT for valid credentials (case-insensitive email)', async () => {
      const { authService, tokenService } = createSubject();

      await authService.register({
        name: 'Bob Builder',
        email: 'bob@example.com',
        password: 'CorrectHorse99!',
      });

      const result = await authService.login({
        email: '  BOB@Example.COM  ',
        password: 'CorrectHorse99!',
      });

      expect(result.user).toEqual({
        id: 'user-1',
        name: 'Bob Builder',
        email: 'bob@example.com',
        role: 'USER',
        createdAt: new Date('2026-12-10T15:00:00.000Z'),
      });
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(tokenService.verifyToken(result.token)).toEqual({
        userId: 'user-1',
        email: 'bob@example.com',
        role: 'USER',
      });
    });

    it('rejects unknown email with UnauthorizedError', async () => {
      const { authService } = createSubject();

      await expect(
        authService.login({
          email: 'nobody@example.com',
          password: 'SomePassword123!',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedError);
    });

    it('rejects wrong password with UnauthorizedError', async () => {
      const { authService } = createSubject();

      await authService.register({
        name: 'Bob Builder',
        email: 'bob@example.com',
        password: 'CorrectHorse99!',
      });

      await expect(
        authService.login({
          email: 'bob@example.com',
          password: 'WrongPassword123!',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedError);

      await expect(
        authService.login({
          email: 'bob@example.com',
          password: '   ',
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('JwtTokenService & PrismaAuthRepository edge cases', () => {
    const originalJwtSecret = process.env.JWT_SECRET;

    afterEach(() => {
      if (originalJwtSecret === undefined) {
        delete process.env.JWT_SECRET;
      } else {
        process.env.JWT_SECRET = originalJwtSecret;
      }
    });

    it('throws a configuration error when JWT_SECRET is missing', () => {
      delete process.env.JWT_SECRET;
      const service = new JwtTokenService();

      expect(() =>
        service.signToken({ userId: 'u1', email: 'u@example.com', role: 'USER' }),
      ).toThrow('JWT_SECRET environment variable is required');
    });

    it('rejects tokens signed with a different secret', () => {
      const signer = new JwtTokenService({ secret: 'secret-one-for-signing-32-chars-min' });
      const verifier = new JwtTokenService({ secret: 'secret-two-for-verifying-32-chars' });

      const token = signer.signToken({ userId: 'u1', email: 'u@example.com', role: 'USER' });
      expect(() => verifier.verifyToken(token)).toThrow(UnauthorizedError);
    });

    it('delegates findByEmail and create with explicit projections in PrismaAuthRepository', async () => {
      const sampleUser: UserRecord = {
        id: 'u-prisma-1',
        name: 'Prisma User',
        email: 'prisma@example.com',
        passwordHash: '$2b$10$hash',
        role: 'USER',
        createdAt: new Date('2026-12-10T15:00:00.000Z'),
      };
      const safeSampleUser = {
        id: sampleUser.id,
        name: sampleUser.name,
        email: sampleUser.email,
        role: sampleUser.role,
        createdAt: sampleUser.createdAt,
      };

      const findUnique = vi.fn().mockResolvedValue(sampleUser);
      const create = vi.fn().mockResolvedValue(safeSampleUser);
      const mockPrisma = { user: { findUnique, create } } as unknown as PrismaClient;

      const repository = new PrismaAuthRepository(mockPrisma);

      const found = await repository.findByEmail('prisma@example.com');
      expect(found).toEqual(sampleUser);
      expect(findUnique).toHaveBeenCalledWith({
        where: { email: 'prisma@example.com' },
        select: {
          id: true,
          name: true,
          email: true,
          passwordHash: true,
          role: true,
          createdAt: true,
        },
      });

      const created = await repository.create({
        name: 'Prisma User',
        email: 'prisma@example.com',
        passwordHash: '$2b$10$hash',
        role: 'USER',
      });
      expect(created).toEqual(safeSampleUser);
      expect(created).not.toHaveProperty('passwordHash');
      expect(create).toHaveBeenCalledWith({
        data: {
          name: 'Prisma User',
          email: 'prisma@example.com',
          passwordHash: '$2b$10$hash',
          role: 'USER',
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });
    });

    it('maps Prisma P2002 unique email error to ConflictError in PrismaAuthRepository', async () => {
      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['email'] },
      });

      const mockPrisma = {
        user: {
          findUnique: vi.fn(),
          create: vi.fn().mockRejectedValue(p2002),
        },
      } as unknown as PrismaClient;

      const repository = new PrismaAuthRepository(mockPrisma);

      await expect(
        repository.create({
          name: 'Dup',
          email: 'dup@example.com',
          passwordHash: '$2b$10$hash',
          role: 'USER',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
