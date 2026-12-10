/**
 * Validates required runtime environment variables at server startup so the
 * process fails fast with a clear diagnostic instead of running misconfigured.
 */
export function assertRequiredRuntimeEnv(): void {
  const missing: string[] = [];

  if (!process.env.DATABASE_URL?.trim()) {
    missing.push('DATABASE_URL');
  }
  if (!process.env.JWT_SECRET?.trim()) {
    missing.push('JWT_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(', ')}`,
    );
  }
}

