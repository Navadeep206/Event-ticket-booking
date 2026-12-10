export const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Validates required runtime environment variables at server startup so the
 * process fails fast with a clear diagnostic instead of running misconfigured.
 */
export function assertRequiredRuntimeEnv(): void {
  const missing: string[] = [];

  if (!process.env.DATABASE_URL?.trim()) {
    missing.push('DATABASE_URL');
  }
  const jwtSecret = process.env.JWT_SECRET?.trim();
  if (!jwtSecret) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}`,
    );
  }

  if (jwtSecret && jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long`,
    );
  }
}
