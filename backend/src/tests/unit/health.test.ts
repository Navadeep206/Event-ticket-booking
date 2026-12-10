import type { Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createApp,
  getHealthStatus,
  healthHandler,
  resolveCorsOrigin,
} from '../../app.js';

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
});
