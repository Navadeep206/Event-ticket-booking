import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, getApiBaseUrl } from '../api/client';
import { formatEventDate } from '../utils/formatters';

describe('API Client & Formatter Edge Cases', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('normalizes network rejections and non-JSON responses in apiRequest', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Failed to fetch')),
    );

    await expect(apiRequest('/events')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response('not-json', { status: 502, headers: { 'Content-Type': 'text/plain' } }),
      ),
    );

    await expect(apiRequest('events')).rejects.toBeInstanceOf(ApiError);
  });

  it('rethrows AbortError directly without wrapping it as a NETWORK_ERROR', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('The operation was aborted.', 'AbortError');
    controller.abort(abortError);

    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValueOnce(abortError));

    await expect(apiRequest('/events', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('trims trailing slashes in getApiBaseUrl and falls back cleanly on invalid date strings', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:4000/api///');
    expect(getApiBaseUrl()).toBe('http://localhost:4000/api');

    expect(formatEventDate('not-a-date')).toBe('not-a-date');
  });
});

