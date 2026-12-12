import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

describe('App scaffold', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the Event Ticket Booking System heading', () => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'app-test-token',
        user: { id: 'user-1', name: 'Test User', email: 'test@example.com', role: 'USER' },
      }),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(JSON.stringify({ events: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: /event ticket booking system/i }),
    ).toBeInTheDocument();
  });
});
