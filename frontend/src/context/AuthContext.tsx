import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  loginUser,
  registerUser,
  type AuthResponse,
  type AuthUser,
  type LoginPayload,
  type RegisterPayload,
} from '../api/auth.api';
import { setUnauthorizedHandler } from '../api/client';

const AUTH_STORAGE_KEY = 'etb_auth_session';

interface StoredAuthSession {
  user: AuthUser;
  token: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (payload: LoginPayload) => Promise<AuthResponse>;
  register: (payload: RegisterPayload) => Promise<AuthResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isJwtExpired(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return false;
  }
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

function isValidStoredSession(
  parsed: Partial<StoredAuthSession> | null,
): parsed is StoredAuthSession {
  if (!parsed || typeof parsed.token !== 'string' || parsed.token.length === 0) {
    return false;
  }
  if (isJwtExpired(parsed.token)) {
    return false;
  }
  const { user } = parsed;
  if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') {
    return false;
  }
  return user.role === 'USER' || user.role === 'ADMIN';
}

function readStoredSession(): StoredAuthSession | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredAuthSession>;
    if (!isValidStoredSession(parsed)) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getStoredAuthToken(): string | null {
  return readStoredSession()?.token ?? null;
}

/**
 * Resolves an explicit auth token when supplied, falling back to the
 * persisted session token only when `token` is `undefined`.
 */
export function resolveAuthToken(token?: string | null): string | null {
  return token !== undefined ? token : getStoredAuthToken();
}

function writeStoredSession(session: StoredAuthSession | null): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }

  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}

function useAuthCallbacks(persistSession: (next: StoredAuthSession | null) => void) {
  const logout = useCallback(() => persistSession(null), [persistSession]);

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthResponse> => {
      const response = await loginUser(payload);
      persistSession({ user: response.user, token: response.token });
      return response;
    },
    [persistSession],
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthResponse> => {
      const response = await registerUser(payload);
      persistSession({ user: response.user, token: response.token });
      return response;
    },
    [persistSession],
  );

  return { login, register, logout };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoredAuthSession | null>(() => readStoredSession());
  const persistSession = useCallback((nextSession: StoredAuthSession | null) => {
    setSession(nextSession);
    writeStoredSession(nextSession);
  }, []);
  const { login, register, logout } = useAuthCallbacks(persistSession);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: Boolean(session?.user && session?.token),
      isAdmin: session?.user.role === 'ADMIN',
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

