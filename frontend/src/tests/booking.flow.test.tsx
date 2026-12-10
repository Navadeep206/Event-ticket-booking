import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { bookEventTickets } from '../api/bookings.api';
import { AuthProvider } from '../context/AuthContext';
import { EventsDashboardPage } from '../pages/EventsDashboardPage';
import type { EventItem } from '../types/event.types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedLoggedInUser(token = 'user-jwt-token') {
  window.localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({
      token,
      user: {
        id: 'user-1',
        name: 'Alice Buyer',
        email: 'alice@example.com',
        role: 'USER',
      },
    }),
  );
}

const eligibleEvent: EventItem = {
  id: 'evt-1',
  eventCode: 'ROCK-2026',
  name: 'Winter Rock Fest',
  venue: 'Grand Arena',
  category: 'Concert',
  startsAt: '2026-12-20T19:00:00.000Z',
  ticketPrice: 19.99,
  availableSeats: 5,
};

const soldOutEvent: EventItem = {
  id: 'evt-2',
  eventCode: 'CONF-2026',
  name: 'Sold Out Conf',
  venue: 'Tech Hub',
  category: 'Conference',
  startsAt: '2026-12-22T09:00:00.000Z',
  ticketPrice: 50,
  availableSeats: 0,
};

const startedEvent: EventItem = {
  id: 'evt-3',
  eventCode: 'PAST-2026',
  name: 'Started Show',
  venue: 'Old Theatre',
  category: 'Theatre',
  startsAt: '2026-12-10T10:00:00.000Z',
  ticketPrice: 30,
  availableSeats: 12,
};

describe('Ticket Booking Flow & Guarded Book Button', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows Login to Book when unauthenticated and disables Book for sold-out and started events', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ events: [eligibleEvent, soldOutEvent, startedEvent] }),
    );

    render(
      <MemoryRouter>
        <AuthProvider>
          <EventsDashboardPage now={new Date('2026-12-15T10:00:00.000Z')} />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: /login to book/i })).toHaveAttribute(
      'href',
      '/login',
    );

    const soldOutButton = screen.getByRole('button', {
      name: /book sold out conf \(sold out\)/i,
    });
    expect(soldOutButton).toBeDisabled();

    const startedButton = screen.getByRole('button', {
      name: /book started show \(event started\)/i,
    });
    expect(startedButton).toBeDisabled();
  });

  it('calculates live total, submits booking, updates availableSeats, and shows confirmation banner', async () => {
    seedLoggedInUser('jwt-alice-123');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [eligibleEvent] }))
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: 'bk-101',
              userId: 'user-1',
              eventId: 'evt-1',
              ticketsCount: 3,
              totalPrice: 59.97,
              bookedAt: '2026-12-15T10:00:00.000Z',
              status: 'CONFIRMED',
              event: {
                id: 'evt-1',
                eventCode: 'ROCK-2026',
                name: 'Winter Rock Fest',
                venue: 'Grand Arena',
                category: 'Concert',
                startsAt: '2026-12-20T19:00:00.000Z',
                ticketPrice: 19.99,
              },
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: 'bk-102',
              userId: 'user-1',
              eventId: 'evt-1',
              ticketsCount: 2,
              totalPrice: 39.98,
              bookedAt: '2026-12-15T10:01:00.000Z',
              status: 'CONFIRMED',
            },
          },
          201,
        ),
      );

    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('5 seats left')).toBeInTheDocument();
    });

    const ticketsInput = screen.getByLabelText(/tickets/i);
    fireEvent.change(ticketsInput, { target: { value: '3' } });
    expect(screen.getByText('$59.97')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /book winter rock fest/i }));

    await waitFor(() => {
      expect(screen.getByText(/booking confirmed!/i)).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/evt-1/book',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ tickets: 3 }),
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-alice-123',
        }),
      }),
    );

    expect(screen.getByText('bk-101')).toBeInTheDocument();
    expect(screen.getByText('2 seats left')).toBeInTheDocument();

    // Book remaining 2 seats -> event transitions to Sold Out with disabled Book button
    fireEvent.change(screen.getByLabelText(/tickets/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /book winter rock fest/i }));

    await waitFor(() => {
      expect(screen.getByText('bk-102')).toBeInTheDocument();
    });

    expect(
      screen.getByRole('button', { name: /book winter rock fest \(sold out\)/i }),
    ).toBeDisabled();
  });

  it('validates invalid ticket counts client-side and handles backend booking errors without mutating seats', async () => {
    seedLoggedInUser('jwt-alice-123');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [eligibleEvent] }))
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'VALIDATION_ERROR', message: 'Not enough available seats' } },
          400,
        ),
      );

    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('5 seats left')).toBeInTheDocument();
    });

    const ticketsInput = screen.getByLabelText(/tickets/i);
    fireEvent.change(ticketsInput, { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /book winter rock fest/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/whole number of tickets/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.change(ticketsInput, { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: /book winter rock fest/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/only 5 seats are available/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Valid client count rejected by backend -> error shown and 5 seats left preserved
    fireEvent.change(ticketsInput, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /book winter rock fest/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/not enough available seats/i);
    });
    expect(screen.getByText('5 seats left')).toBeInTheDocument();
  });

  it('bookEventTickets encodes eventId and uses stored auth token fallback when omitted', async () => {
    seedLoggedInUser('stored-token-99');
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          booking: {
            id: 'bk-99',
            userId: 'user-1',
            eventId: 'evt/1',
            ticketsCount: 1,
            totalPrice: 20,
            bookedAt: '2026-12-15T10:00:00.000Z',
            status: 'CONFIRMED',
          },
        },
        201,
      ),
    );

    const booking = await bookEventTickets('evt/1', 1);
    expect(booking.id).toBe('bk-99');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/events/evt%2F1/book',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer stored-token-99',
        }),
      }),
    );
  });
});

