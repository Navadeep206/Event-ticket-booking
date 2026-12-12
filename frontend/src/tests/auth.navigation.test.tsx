import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ApiError, apiRequest } from '../api/client';

describe('AuthContext, Navbar & Route Guards', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows Login/Register and protects /events, /bookings, and /admin when logged out', () => {
    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /login/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /register/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /my bookings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();
  });

  it('allows USER to view /bookings, blocks /admin, and clears session on Logout', () => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'user-jwt',
        user: {
          id: 'u1',
          name: 'Regular User',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /my bookings/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument();

    // Logout clears user & token and redirects to /login
    fireEvent.click(screen.getByRole('button', { name: /logout/i }));
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();
  });

  it('blocks non-admin USER from /admin with Admin Access Required', () => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'user-jwt',
        user: {
          id: 'u1',
          name: 'Regular User',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/admin access required/i);
  });

  it('allows ADMIN to view Admin link, ADMIN badge, and /admin console', () => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'admin-jwt',
        user: {
          id: 'a1',
          name: 'Admin Alice',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /admin console/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^admin$/i })).toBeInTheDocument();
    expect(screen.getByText('ADMIN')).toBeInTheDocument();
  });

  it('attaches Bearer token in apiRequest and clears session when an authenticated request gets 401', async () => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'expired-jwt',
        user: {
          id: 'u1',
          name: 'Alice',
          email: 'alice@example.com',
          role: 'USER',
        },
      }),
    );

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Token expired' } }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>,
    );

    await expect(apiRequest('/bookings/me', { token: 'expired-jwt' })).rejects.toBeInstanceOf(
      ApiError,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/bookings/me',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer expired-jwt',
        }),
      }),
    );

    await waitFor(() => {
      expect(window.localStorage.getItem('etb_auth_session')).toBeNull();
    });
  });

  it('purges an expired JWT stored in localStorage immediately on initial render', () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const pastExp = Math.floor(Date.now() / 1000) - 60;
    const payload = btoa(JSON.stringify({ sub: 'u1', exp: pastExp }));
    const expiredJwt = `${header}.${payload}.sig`;

    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: expiredJwt,
        user: {
          id: 'u1',
          name: 'Expired User',
          email: 'expired@example.com',
          role: 'USER',
        },
      }),
    );

    render(
      <MemoryRouter initialEntries={['/bookings']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument();
    expect(window.localStorage.getItem('etb_auth_session')).toBeNull();
  });
});

