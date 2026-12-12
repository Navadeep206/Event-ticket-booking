import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Login & Register Forms', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('RegisterPage', () => {
    it('shows client-side validation errors for empty name, invalid email, and short password', async () => {
      render(
        <MemoryRouter initialEntries={['/register']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /create account/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/full name is required/i);

      fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bad-email' } });
      fireEvent.click(screen.getByRole('button', { name: /create account/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/valid email address/i);

      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'alice@example.com' },
      });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: '        ' } });
      fireEvent.click(screen.getByRole('button', { name: /create account/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/password cannot be blank/i);

      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: '12345' } });
      fireEvent.click(screen.getByRole('button', { name: /create account/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/at least 8 characters/i);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('submits valid registration, shows loading state, persists session, and navigates to events', async () => {
      let resolveFetch!: (value: Response) => void;
      fetchMock
        .mockReturnValueOnce(
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
        )
        .mockResolvedValueOnce(jsonResponse({ events: [] }));

      render(
        <MemoryRouter initialEntries={['/register']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Alice Johnson' } });
      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'alice@example.com' },
      });
      fireEvent.change(screen.getByLabelText(/password/i), {
        target: { value: 'StrongPassword123!' },
      });

      fireEvent.click(screen.getByRole('button', { name: /create account/i }));

      expect(screen.getByRole('button', { name: /creating account/i })).toBeDisabled();

      resolveFetch(
        jsonResponse(
          {
            user: {
              id: 'user-1',
              name: 'Alice Johnson',
              email: 'alice@example.com',
              role: 'USER',
            },
            token: 'jwt-token-alice',
          },
          201,
        ),
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /event ticket booking system/i }),
        ).toBeInTheDocument();
      });

      expect(screen.getByText('Alice Johnson')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /logout/i })).toBeInTheDocument();
      expect(window.localStorage.getItem('etb_auth_session')).toContain('jwt-token-alice');
    });

    it('displays API error banner when registration fails', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'CONFLICT',
              message: 'An account with this email already exists',
            },
          },
          409,
        ),
      );

      render(
        <MemoryRouter initialEntries={['/register']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Alice' } });
      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'alice@example.com' },
      });
      fireEvent.change(screen.getByLabelText(/password/i), {
        target: { value: 'StrongPassword123!' },
      });

      fireEvent.click(screen.getByRole('button', { name: /create account/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(
          /an account with this email already exists/i,
        );
      });
    });
  });

  describe('LoginPage', () => {
    it('shows client-side validation errors for missing/invalid email and missing password', () => {
      render(
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/email is required/i);

      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'invalid' } });
      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/valid email address/i);

      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: '   ' } });
      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/password is required/i);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('submits login credentials, shows loading state, stores session, and redirects', async () => {
      let resolveFetch!: (value: Response) => void;
      fetchMock
        .mockReturnValueOnce(
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          }),
        )
        .mockResolvedValueOnce(jsonResponse({ events: [] }));

      render(
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
      fireEvent.change(screen.getByLabelText(/password/i), {
        target: { value: 'CorrectHorse99!' },
      });
      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

      expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();

      resolveFetch(
        jsonResponse({
          user: {
            id: 'user-2',
            name: 'Bob Builder',
            email: 'bob@example.com',
            role: 'USER',
          },
          token: 'jwt-token-bob',
        }),
      );

      await waitFor(() => {
        expect(
          screen.getByRole('heading', { name: /event ticket booking system/i }),
        ).toBeInTheDocument();
      });
      expect(screen.getByText('Bob Builder')).toBeInTheDocument();
    });

    it('displays API error banner on invalid login credentials', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: 'UNAUTHORIZED',
              message: 'Invalid email or password',
            },
          },
          401,
        ),
      );

      render(
        <MemoryRouter initialEntries={['/login']}>
          <App />
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'bob@example.com' } });
      fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'wrongpass' } });
      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/invalid email or password/i);
      });
    });
  });
});

