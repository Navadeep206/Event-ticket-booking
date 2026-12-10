import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createApp,
  createReadinessHandler,
  getHealthStatus,
  healthHandler,
  resolveCorsOrigin,
  resolveTrustProxy,
} from '../../app.js';
import {
  createRateLimiter,
  securityHeadersMiddleware,
} from '../../middleware/security.middleware.js';

describe('Backend health & CORS configuration', () => {
  const originalCorsOrigin = process.env.CORS_ORIGIN;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (originalCorsOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = originalCorsOrigin;
    }
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('returns ok status payload from getHealthStatus', () => {
    expect(getHealthStatus()).toEqual({
      status: 'ok',
      service: 'event-ticket-booking-backend',
    });
  });

  it('responds with 200 and JSON payload in healthHandler', () => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const mockRes = { status } as unknown as Response;

    healthHandler({} as Request, mockRes);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({
      status: 'ok',
      service: 'event-ticket-booking-backend',
    });
  });

  it('creates an Express app instance', () => {
    const app = createApp({
      tokenService: {
        signToken: () => 't',
        verifyToken: () => ({ userId: 'u', email: 'u@example.com', role: 'USER' }),
      },
      authService: {} as never,
      eventService: {} as never,
      bookingService: {} as never,
    });
    expect(typeof app).toBe('function');
  });

  it('resolves CORS origins from explicit override, CORS_ORIGIN env, or environment-safe defaults', () => {
    expect(resolveCorsOrigin('https://app.example.com')).toBe('https://app.example.com');

    process.env.CORS_ORIGIN = 'https://a.example.com, https://b.example.com';
    expect(resolveCorsOrigin()).toEqual(['https://a.example.com', 'https://b.example.com']);

    process.env.CORS_ORIGIN = 'https://single.example.com';
    expect(resolveCorsOrigin()).toBe('https://single.example.com');

    delete process.env.CORS_ORIGIN;
    process.env.NODE_ENV = 'development';
    expect(resolveCorsOrigin()).toEqual(['http://localhost:5173', 'http://127.0.0.1:5173']);

    process.env.NODE_ENV = 'production';
    expect(resolveCorsOrigin()).toBe(false);
  });

  it('sets defensive security headers and enforces auth rate limiting', async () => {
    const headers = new Map<string, string>();
    const res = {
      setHeader: (k: string, v: string) => headers.set(k, v),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;
    const next = vi.fn() as unknown as NextFunction;

    process.env.NODE_ENV = 'production';
    securityHeadersMiddleware({} as Request, res, next);
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('Strict-Transport-Security')).toContain('max-age=');
    expect(next).toHaveBeenCalledTimes(1);

    let nowMs = 10_000;
    const limiter = createRateLimiter({ windowMs: 1000, maxRequests: 2, now: () => nowMs });
    const req = { ip: '10.0.0.1', socket: {} } as unknown as Request;

    limiter(req, res, next);
    limiter(req, res, next);
    limiter(req, res, next);
    expect((res.status as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith(429);

    nowMs += 1500;
    limiter(req, res, next);
    expect(next).toHaveBeenCalledTimes(4);

    const readyJson = vi.fn();
    const readyRes = { status: vi.fn().mockReturnValue({ json: readyJson }) } as unknown as Response;
    await createReadinessHandler(async () => undefined)({} as Request, readyRes, next);
    expect(readyRes.status).toHaveBeenCalledWith(200);

    await createReadinessHandler(async () => {
      throw new Error('DB down');
    })({} as Request, readyRes, next);
    expect(readyRes.status).toHaveBeenCalledWith(503);

    delete process.env.TRUST_PROXY;
    process.env.NODE_ENV = 'development';
    expect(resolveTrustProxy()).toBe(false);
    process.env.TRUST_PROXY = 'true';
    expect(resolveTrustProxy()).toBe(1);
    delete process.env.TRUST_PROXY;
    process.env.NODE_ENV = 'production';
    expect(resolveTrustProxy()).toBe(1);
    expect(resolveTrustProxy(false)).toBe(false);
  });
});
