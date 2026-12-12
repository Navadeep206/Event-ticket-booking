import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { buildEventSearchQuery } from '../api/events.api';
import { EventCard } from '../components/EventCard';
import type { EventItem } from '../types/event.types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleEvents: EventItem[] = [
  {
    id: 'evt-1',
    eventCode: 'ROCK-2026',
    name: 'Winter Rock Fest',
    venue: 'Grand Arena',
    category: 'Concert',
    startsAt: '2026-12-20T19:00:00.000Z',
    ticketPrice: 49.99,
    availableSeats: 25,
  },
  {
    id: 'evt-2',
    eventCode: 'CONF-2026',
    name: 'TypeScript Summit',
    venue: 'Convention Center',
    category: 'Conference',
    startsAt: '2026-12-24T09:00:00.000Z',
    ticketPrice: 120,
    availableSeats: 0,
  },
];

describe('Events Dashboard, Search & Filter Bar', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    window.localStorage.setItem(
      'etb_auth_session',
      JSON.stringify({
        token: 'dashboard-test-token',
        user: { id: 'user-1', name: 'Test User', email: 'test@example.com', role: 'USER' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows loading state then renders upcoming events with details and sold-out status', async () => {
    let resolveFetch!: (value: Response) => void;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );

    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/loading upcoming events/i);

    resolveFetch(jsonResponse({ events: sampleEvents }));

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(screen.getByText('ROCK-2026')).toBeInTheDocument();
    expect(screen.getByText('Grand Arena')).toBeInTheDocument();
    expect(screen.getAllByText('$49.99')).toHaveLength(2);
    expect(screen.getByText('25 seats left')).toBeInTheDocument();

    expect(screen.getByText('TypeScript Summit')).toBeInTheDocument();
    expect(screen.getByText('CONF-2026')).toBeInTheDocument();
    expect(screen.getByText('Sold Out')).toBeInTheDocument();
  });

  it('renders Started / Past badge on EventCard when startsAt <= now', () => {
    const pastEvent: EventItem = {
      ...sampleEvents[0]!,
      startsAt: '2026-12-10T10:00:00.000Z',
      availableSeats: 10,
    };

    render(
      <EventCard
        event={pastEvent}
        now={new Date('2026-12-10T10:00:00.000Z')}
      />,
    );

    expect(screen.getByText('Started / Past')).toBeInTheDocument();
    expect(screen.getByText(/booking closed for started events/i)).toBeInTheDocument();
  });

  it('calls /api/events/search with active filters and resets back to /api/events', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: sampleEvents }))
      .mockResolvedValueOnce(jsonResponse({ events: [sampleEvents[0]!] }))
      .mockResolvedValueOnce(jsonResponse({ events: sampleEvents }));

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Winter' } });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Grand' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Concert' } });
    fireEvent.change(screen.getByLabelText(/from date/i), { target: { value: '2026-12-18' } });
    fireEvent.change(screen.getByLabelText(/to date/i), { target: { value: '2026-12-22' } });
    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '20' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '80' } });

    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const searchCallUrl = fetchMock.mock.calls[1]?.[0] as string;
    expect(searchCallUrl).toContain('/api/events/search?');
    expect(searchCallUrl).toContain('name=Winter');
    expect(searchCallUrl).toContain('venue=Grand');
    expect(searchCallUrl).toContain('category=Concert');
    expect(searchCallUrl).toContain('from=2026-12-18T00%3A00%3A00.000Z');
    expect(searchCallUrl).toContain('to=2026-12-22T23%3A59%3A59.999Z');
    expect(searchCallUrl).toContain('minPrice=20');
    expect(searchCallUrl).toContain('maxPrice=80');

    await waitFor(() => {
      expect(screen.queryByText('TypeScript Summit')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });
    expect(fetchMock.mock.calls[2]?.[0]).toBe('/api/events');
    expect(screen.getByText('TypeScript Summit')).toBeInTheDocument();

    // Supports filtering by custom categories beyond the suggested presets
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: [] }));
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Hackathon' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(4);
    });
    expect(fetchMock.mock.calls[3]?.[0]).toBe('/api/events/search?category=Hackathon');
  });

  it('validates inverted price/date ranges client-side without calling API', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: sampleEvents }));

    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      /min price must not exceed max price/i,
    );

    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '-5' } });
    fireEvent.change(screen.getByLabelText(/max price/i), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(
      /minimum price must be zero or greater/i,
    );

    fireEvent.change(screen.getByLabelText(/min price/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/from date/i), { target: { value: '2026-12-25' } });
    fireEvent.change(screen.getByLabelText(/to date/i), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/from date must not be after to date/i);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('renders filtered empty state and API error state with retry', async () => {
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Database unavailable' } },
          500,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ events: sampleEvents }))
      .mockResolvedValueOnce(jsonResponse({ events: [] }));

    render(
      <MemoryRouter initialEntries={['/events']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/database unavailable/i);
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/event name/i), {
      target: { value: 'Nonexistent' },
    });
    fireEvent.click(screen.getByRole('button', { name: /apply filters/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/no upcoming events match your search filters/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /clear filters/i })).toBeInTheDocument();
  });

  it('omits empty fields in buildEventSearchQuery', () => {
    expect(
      buildEventSearchQuery({
        name: '  ',
        category: 'Sports',
        minPrice: '',
        maxPrice: 50,
      }),
    ).toBe('category=Sports&maxPrice=50');
  });

  it('automatically removes an event from the dashboard once its start time completes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-11T10:00:00.000Z'));

    try {
      const expiringEvent: EventItem = {
        id: 'evt-soon-expire',
        eventCode: 'EXP-1',
        name: 'Flash Concert',
        venue: 'Main Stage',
        category: 'Concert',
        startsAt: '2026-12-11T10:00:02.000Z',
        ticketPrice: 25,
        availableSeats: 10,
      };
      fetchMock.mockResolvedValueOnce(jsonResponse({ events: [expiringEvent] }));

      render(
        <MemoryRouter initialEntries={['/events']}>
          <App />
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Flash Concert')).toBeInTheDocument();
      });

      await vi.advanceTimersByTimeAsync(2500);

      await waitFor(() => {
        expect(screen.queryByText('Flash Concert')).not.toBeInTheDocument();
      });
      expect(screen.getByText(/no upcoming events are scheduled right now/i)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

