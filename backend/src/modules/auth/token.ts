import jwt, { type JwtPayload } from 'jsonwebtoken';
import { MIN_JWT_SECRET_LENGTH } from '../../config/env.js';
import { UnauthorizedError } from '../../middleware/error.middleware.js';
import type { AuthenticatedUser, TokenService, UserRole } from './auth.types.js';

const DEFAULT_EXPIRES_IN_SECONDS = 3600;

interface JwtTokenServiceOptions {
  secret?: string;
  expiresInSeconds?: number;
  now?: () => number;
}

function isValidRole(value: unknown): value is UserRole {
  return value === 'USER' || value === 'ADMIN';
}

function extractVerifiedUser(decoded: string | JwtPayload): AuthenticatedUser {
  if (typeof decoded === 'string') {
    throw new UnauthorizedError('Invalid authentication token');
  }

  const payload = decoded as JwtPayload & { email?: unknown; role?: unknown };
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.email !== 'string' ||
    !isValidRole(payload.role)
  ) {
    throw new UnauthorizedError('Invalid authentication token');
  }

  return {
    userId: payload.sub,
    email: payload.email,
    role: payload.role,
  };
}

/**
 * JWT signing and verification service using HMAC-SHA256 (`HS256`).
 * Supports deterministic clock injection (`now`) for unit tests.
 */
export class JwtTokenService implements TokenService {
  private readonly explicitSecret?: string;
  private readonly expiresInSeconds: number;
  private readonly now?: () => number;

  constructor(options: JwtTokenServiceOptions = {}) {
    this.explicitSecret = options.secret;
    this.expiresInSeconds = options.expiresInSeconds ?? DEFAULT_EXPIRES_IN_SECONDS;
    this.now = options.now;
  }

  private getSecret(): string {
    const secret = (this.explicitSecret ?? process.env.JWT_SECRET)?.trim();
    if (!secret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    if (secret.length < MIN_JWT_SECRET_LENGTH) {
      throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long`);
    }
    return secret;
  }

  signToken(user: AuthenticatedUser): string {
    const secret = this.getSecret();
    const basePayload = {
      sub: user.userId,
      email: user.email,
      role: user.role,
    };

    if (this.now) {
      const issuedAt = Math.floor(this.now());
      return jwt.sign(
        {
          ...basePayload,
          iat: issuedAt,
          exp: issuedAt + this.expiresInSeconds,
        },
        secret,
        { algorithm: 'HS256' },
      );
    }

    return jwt.sign(basePayload, secret, {
      algorithm: 'HS256',
      expiresIn: this.expiresInSeconds,
    });
  }

  verifyToken(token: string): AuthenticatedUser {
    const secret = this.getSecret();

    try {
      const verifyOptions: jwt.VerifyOptions = {
        algorithms: ['HS256'],
        ...(this.now ? { clockTimestamp: Math.floor(this.now()) } : {}),
      };
      const decoded = jwt.verify(token, secret, verifyOptions);
      return extractVerifiedUser(decoded);
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }
}

