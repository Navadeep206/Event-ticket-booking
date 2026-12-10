import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMyBookings } from '../api/bookings.api';
import { AuthProvider } from '../context/AuthContext';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import type { BookingItem } from '../types/booking.types';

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

const sampleBookings: BookingItem[] = [
  {
    id: 'bk-upcoming-confirmed',
    userId: 'user-1',
    eventId: 'evt-1',
    ticketsCount: 2,
    totalPrice: 99.98,
    bookedAt: '2026-12-10T10:00:00.000Z',
    status: 'CONFIRMED',
    event: {
      id: 'evt-1',
      eventCode: 'ROCK-2026',
      name: 'Winter Rock Fest',
      venue: 'Grand Arena',
      category: 'Concert',
      startsAt: '2026-12-20T19:00:00.000Z',
      ticketPrice: 49.99,
    },
  },
  {
    id: 'bk-started-confirmed',
    userId: 'user-1',
    eventId: 'evt-2',
    ticketsCount: 1,
    totalPrice: 35,
    bookedAt: '2026-12-01T10:00:00.000Z',
    status: 'CONFIRMED',
    event: {
      id: 'evt-2',
      eventCode: 'PAST-2026',
      name: 'Past Comedy Night',
      venue: 'Laugh Club',
      category: 'Comedy',
      startsAt: '2026-12-12T20:00:00.000Z',
      ticketPrice: 35,
    },
  },
  {
    id: 'bk-already-cancelled',
    userId: 'user-1',
    eventId: 'evt-3',
    ticketsCount: 3,
    totalPrice: 150,
    bookedAt: '2026-12-08T10:00:00.000Z',
    status: 'CANCELLED',
    event: {
      id: 'evt-3',
      eventCode: 'CONF-2026',
      name: 'Tech Summit',
      venue: 'Expo Center',
      category: 'Conference',
      startsAt: '2026-12-28T09:00:00.000Z',
      ticketPrice: 50,
    },
  },
];

describe('My Bookings Page & Cancellation Flow', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const fixedNow = new Date('2026-12-15T10:00:00.000Z');

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads bookings, renders details and status badges, and shows Cancel only on eligible CONFIRMED upcoming bookings', async () => {
    seedLoggedInUser('jwt-user-1');
    fetchMock.mockResolvedValueOnce(jsonResponse({ bookings: sampleBookings }));

    render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage now={fixedNow} />
        </AuthProvider>
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/loading your bookings/i);

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(screen.getByText('ROCK-2026')).toBeInTheDocument();
    expect(screen.getByText('Grand Arena')).toBeInTheDocument();
    expect(screen.getByText('$99.98')).toBeInTheDocument();
    expect(screen.getByText('2 tickets')).toBeInTheDocument();

    expect(screen.getByText('Past Comedy Night')).toBeInTheDocument();
    expect(screen.getByText('Event Started — Cannot Cancel')).toBeInTheDocument();

    expect(screen.getByText('Tech Summit')).toBeInTheDocument();
    expect(screen.getByText('Already Cancelled')).toBeInTheDocument();

    // Only one Cancel button should exist (for bk-upcoming-confirmed)
    const cancelButtons = screen.getAllByRole('button', { name: /cancel booking/i });
    expect(cancelButtons).toHaveLength(1);
    expect(cancelButtons[0]).toHaveAttribute(
      'aria-label',
      'Cancel booking bk-upcoming-confirmed',
    );
  });

  it('cancels an eligible booking, shows loading & confirmation feedback, and updates status to CANCELLED', async () => {
    seedLoggedInUser('jwt-user-1');
    let resolveCancel!: (value: Response) => void;

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ bookings: [sampleBookings[0]!] }))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveCancel = resolve;
        }),
      );

    render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage now={fixedNow} />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    const cancelBtn = screen.getByRole('button', {
      name: /cancel booking bk-upcoming-confirmed/i,
    });
    fireEvent.click(cancelBtn);

    expect(screen.getByRole('button', { name: /cancel booking/i })).toBeDisabled();
    expect(screen.getByText(/cancelling\.\.\./i)).toBeInTheDocument();

    resolveCancel(
      jsonResponse({
        booking: {
          ...sampleBookings[0]!,
          status: 'CANCELLED',
        },
      }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/booking bk-upcoming-confirmed has been cancelled/i),
      ).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/bookings/bk-upcoming-confirmed/cancel',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-user-1',
        }),
      }),
    );

    expect(screen.getByText('CANCELLED')).toBeInTheDocument();
    expect(screen.getByText('Already Cancelled')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it('displays inline error when cancellation fails without changing CONFIRMED status', async () => {
    seedLoggedInUser('jwt-user-1');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ bookings: [sampleBookings[0]!] }))
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'CONFLICT', message: 'Booking is already cancelled' } },
          409,
        ),
      );

    render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage now={fixedNow} />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /cancel booking bk-upcoming-confirmed/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/booking is already cancelled/i);
    });

    expect(screen.getByText('CONFIRMED')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /cancel booking bk-upcoming-confirmed/i }),
    ).toBeEnabled();
  });

  it('renders empty state with link to events and handles load error with retry', async () => {
    seedLoggedInUser('jwt-user-1');
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Server error' } },
          500,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ bookings: [] }));

    render(
      <MemoryRouter>
        <AuthProvider>
          <MyBookingsPage now={fixedNow} />
        </AuthProvider>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/server error/i);
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/you have no bookings yet/i)).toBeInTheDocument();
    });

    expect(
      screen.getByRole('link', { name: /browse upcoming events/i }),
    ).toHaveAttribute('href', '/events');
  });

  it('fetchMyBookings normalizes both wrapped and raw array responses', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ bookings: [sampleBookings[0]!] }))
      .mockResolvedValueOnce(jsonResponse([sampleBookings[1]!]));

    const wrapped = await fetchMyBookings('tok-1');
    expect(wrapped).toHaveLength(1);
    expect(wrapped[0]?.id).toBe('bk-upcoming-confirmed');

    const rawArray = await fetchMyBookings('tok-1');
    expect(rawArray).toHaveLength(1);
    expect(rawArray[0]?.id).toBe('bk-started-confirmed');
  });
});

