import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { createApp, getHealthStatus, healthHandler } from '../../app.js';

describe('Backend health scaffold', () => {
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
    const app = createApp();
    expect(typeof app).toBe('function');
  });
});
