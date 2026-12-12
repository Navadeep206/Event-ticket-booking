import type { NextFunction, Request, RequestHandler, Response } from 'express';

interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

/**
 * Attaches baseline defensive HTTP security headers on every response.
 */
export function securityHeadersMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

function pruneExpiredBuckets(buckets: Map<string, RateBucket>, nowMs: number): void {
  if (buckets.size < 1000) {
    return;
  }
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= nowMs) {
      buckets.delete(key);
    }
  }
}

function consumeRateLimitToken(
  buckets: Map<string, RateBucket>,
  key: string,
  nowMs: number,
  windowMs: number,
): RateBucket {
  const existing = buckets.get(key);
  const active =
    !existing || existing.resetAt <= nowMs
      ? { count: 0, resetAt: nowMs + windowMs }
      : existing;
  active.count += 1;
  buckets.set(key, active);
  return active;
}

/**
 * Creates a lightweight fixed-window in-memory rate limiter middleware.
 */
export function createRateLimiter({
  windowMs,
  maxRequests,
  now = () => Date.now(),
}: RateLimiterOptions): RequestHandler {
  const buckets = new Map<string, RateBucket>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const nowMs = now();
    pruneExpiredBuckets(buckets, nowMs);

    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const active = consumeRateLimitToken(buckets, key, nowMs, windowMs);

    if (active.count > maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((active.resetAt - nowMs) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' },
      });
      return;
    }

    next();
  };
}

