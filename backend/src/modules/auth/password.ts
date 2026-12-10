import bcrypt from 'bcryptjs';
import type { PasswordHasher } from './auth.types.js';

const DEFAULT_SALT_ROUNDS = 10;

/**
 * Password hashing utility backed by `bcryptjs`.
 */
export class BcryptPasswordHasher implements PasswordHasher {
  private readonly saltRounds: number;

  constructor(saltRounds = DEFAULT_SALT_ROUNDS) {
    this.saltRounds = saltRounds;
  }

  async hash(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, this.saltRounds);
  }

  async compare(plainText: string, passwordHash: string): Promise<boolean> {
    return bcrypt.compare(plainText, passwordHash);
  }
}

