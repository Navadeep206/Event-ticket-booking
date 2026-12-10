export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

type UnauthorizedHandler = () => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/+$/, '');
  }
  return '/api';
}

interface BackendErrorShape {
  error?: {
    code?: string;
    message?: string;
  };
  message?: string;
}

async function parseJsonSafely(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function buildRequestHeaders(options: ApiRequestOptions): Record<string, string> {
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  return headers;
}

async function executeFetch(url: string, options: ApiRequestOptions): Promise<Response> {
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: buildRequestHeaders(options),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
    if (!response) {
      throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Please try again.');
    }
    return response;
  } catch (error) {
    if (
      options.signal?.aborted ||
      (error instanceof DOMException && error.name === 'AbortError') ||
      error instanceof ApiError
    ) {
      throw error;
    }
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server. Please try again.');
  }
}

function toApiError(status: number, payload: unknown): ApiError {
  const errPayload = (payload ?? {}) as BackendErrorShape;
  const code = errPayload.error?.code ?? 'API_ERROR';
  const message =
    errPayload.error?.message ??
    errPayload.message ??
    `Request failed with status ${status}`;
  return new ApiError(status, code, message);
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await executeFetch(`${getApiBaseUrl()}${normalizedPath}`, options);
  const payload = await parseJsonSafely(response);

  if (!response.ok) {
    if (response.status === 401 && options.token && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw toApiError(response.status, payload);
  }

  return payload as T;
}

