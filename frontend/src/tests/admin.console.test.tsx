import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { EventItem } from '../types/event.types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function seedAdminSession(token = 'admin-jwt-token') {
  window.localStorage.setItem(
    'etb_auth_session',
    JSON.stringify({
      token,
      user: {
        id: 'admin-1',
        name: 'Admin Alice',
        email: 'admin@example.com',
        role: 'ADMIN',
      },
    }),
  );
}

const existingEvent: EventItem = {
  id: 'evt-1',
  eventCode: 'ROCK-2026',
  name: 'Winter Rock Fest',
  venue: 'Grand Arena',
  category: 'Concert',
  startsAt: '2026-12-20T19:00:00.000Z',
  ticketPrice: 49.99,
  availableSeats: 25,
};

describe('Admin Console (Create, Edit, Delete Events & Add Seats)', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('creates a new event via POST /api/events and surfaces duplicate eventCode 409 error', async () => {
    seedAdminSession('jwt-admin-1');

    const createdEvent: EventItem = {
      id: 'evt-2',
      eventCode: 'JAZZ-2027',
      name: 'New Year Jazz',
      venue: 'Blue Note',
      category: 'Concert',
      startsAt: '2027-01-05T20:00:00.000Z',
      ticketPrice: 65,
      availableSeats: 120,
    };

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [existingEvent] }))
      .mockResolvedValueOnce(jsonResponse({ event: createdEvent }, 201))
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'CONFLICT', message: "Event code 'JAZZ-2027' already exists" } },
          409,
        ),
      );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/events/admin',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );

    // Client-side validation catches empty form
    fireEvent.click(screen.getByRole('button', { name: /create event/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/event code is required/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Fill valid create form
    fireEvent.change(screen.getByLabelText(/event code/i), { target: { value: 'JAZZ-2027' } });
    fireEvent.change(screen.getByLabelText(/event name/i), {
      target: { value: 'New Year Jazz' },
    });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Blue Note' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Concert' } });
    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2027-01-05T20:00' },
    });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '65' } });
    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '120' } });

    fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(screen.getByText('New Year Jazz')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );
    expect(screen.getByText(/created event jAZZ-2027/i)).toBeInTheDocument();

    // Attempt duplicate eventCode -> 409 Conflict surfaced clearly
    fireEvent.change(screen.getByLabelText(/event code/i), { target: { value: 'JAZZ-2027' } });
    fireEvent.change(screen.getByLabelText(/event name/i), {
      target: { value: 'Duplicate Jazz' },
    });
    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Blue Note' } });
    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Concert' } });
    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2027-01-06T20:00' },
    });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '65' } });
    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '50' } });

    fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /event code 'JAZZ-2027' already exists/i,
      );
    });
    expect(screen.queryByText('Duplicate Jazz')).not.toBeInTheDocument();
  });

  it('edits an existing event via PUT /api/events/:id and updates displayed details', async () => {
    seedAdminSession('jwt-admin-1');
    const updatedEvent: EventItem = {
      ...existingEvent,
      name: 'Winter Rock Fest Reloaded',
      ticketPrice: 75,
    };

    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [existingEvent] }))
      .mockResolvedValueOnce(jsonResponse({ event: updatedEvent }));

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/events/admin',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /edit winter rock fest/i }));
    expect(screen.getByText(/edit event \(rock-2026\)/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/event name/i), {
      target: { value: 'Winter Rock Fest Reloaded' },
    });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '75' } });

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest Reloaded')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/evt-1',
      expect.objectContaining({
        method: 'PUT',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );
    const putCallBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? '{}')) as Record<
      string,
      unknown
    >;
    expect(putCallBody.startsAt).toBeUndefined();
    expect(screen.getByText(/updated event rock-2026/i)).toBeInTheDocument();
  });

  it('deletes an event via DELETE /api/events/:id and removes it from the list', async () => {
    seedAdminSession('jwt-admin-1');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [existingEvent] }))
      .mockResolvedValueOnce(jsonResponse({ message: 'Event deleted successfully' }));

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/events/admin',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );

    // Cancelling confirmation modal aborts DELETE request
    fireEvent.click(screen.getByRole('button', { name: /delete winter rock fest/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();

    // Confirming modal deletes event
    fireEvent.click(screen.getByRole('button', { name: /delete winter rock fest/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(screen.queryByText('Winter Rock Fest')).not.toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/evt-1',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );
    expect(screen.getByText(/event deleted successfully/i)).toBeInTheDocument();
  });

  it('adds seats via POST /api/events/:id/add-seats and rejects invalid seat counts', async () => {
    seedAdminSession('jwt-admin-1');
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events: [existingEvent] }))
      .mockResolvedValueOnce(
        jsonResponse({
          event: {
            ...existingEvent,
            availableSeats: 75,
          },
        }),
      );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('25 available seats')).toBeInTheDocument();
    });

    const seatsInput = screen.getByLabelText(/seats to add for winter rock fest/i);

    // Invalid counts rejected client-side
    for (const invalid of ['0', '-5', '2.5']) {
      fireEvent.change(seatsInput, { target: { value: invalid } });
      fireEvent.click(screen.getByRole('button', { name: /add seats to winter rock fest/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/whole number of at least 1/i);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Valid count 50 -> 25 + 50 = 75
    fireEvent.change(seatsInput, { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: /add seats to winter rock fest/i }));

    await waitFor(() => {
      expect(screen.getByText('75 available seats')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/events/evt-1/add-seats',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ seats: 50 }),
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );
    expect(
      screen.getByText(/added 50 seats to winter rock fest \(now 75 available\)/i),
    ).toBeInTheDocument();
  });

  it('handles AdminPage load error/retry, Cancel Edit, and row-level API failures cleanly', async () => {
    seedAdminSession('jwt-admin-1');
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to load events' } },
          500,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ events: [existingEvent] }))
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'VALIDATION_ERROR', message: 'Seats must be positive' } },
          400,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({ error: { code: 'NOT_FOUND', message: 'Event not found' } }, 404),
      );

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/failed to load events/i);
    });

    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    await waitFor(() => {
      expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/events/admin',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt-admin-1',
        }),
      }),
    );

    // Enter edit mode then cancel edit
    fireEvent.click(screen.getByRole('button', { name: /edit winter rock fest/i }));
    expect(screen.getByText(/edit event \(rock-2026\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cancel edit/i }));
    expect(screen.getByRole('heading', { name: /create new event/i })).toBeInTheDocument();

    // Row-level add-seats API failure
    fireEvent.change(screen.getByLabelText(/seats to add for winter rock fest/i), {
      target: { value: '10' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add seats to winter rock fest/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/seats must be positive/i);
    });

    // Row-level delete API failure preserves row
    fireEvent.click(screen.getByRole('button', { name: /delete winter rock fest/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/event not found/i);
    });
    expect(screen.getByText('Winter Rock Fest')).toBeInTheDocument();
  });

  it('validates every AdminEventForm field cleanly before submitting', () => {
    seedAdminSession('jwt-admin-1');
    fetchMock.mockResolvedValueOnce(jsonResponse({ events: [] }));

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <App />
      </MemoryRouter>,
    );

    const submit = () => fireEvent.click(screen.getByRole('button', { name: /create event/i }));

    fireEvent.change(screen.getByLabelText(/event code/i), { target: { value: 'EVT-1' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/event name is required/i);

    fireEvent.change(screen.getByLabelText(/event name/i), { target: { value: 'Show' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/venue is required/i);

    fireEvent.change(screen.getByLabelText(/venue/i), { target: { value: 'Hall' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/category is required/i);

    fireEvent.change(screen.getByLabelText(/category/i), { target: { value: 'Concert' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/valid start date/i);

    fireEvent.change(screen.getByLabelText(/start date/i), {
      target: { value: '2027-01-10T18:00' },
    });
    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '-10' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/greater than 0/i);

    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '0' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/greater than 0/i);

    fireEvent.change(screen.getByLabelText(/ticket price/i), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '1.5' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 1/i);

    fireEvent.change(screen.getByLabelText(/available seats/i), { target: { value: '0' } });
    submit();
    expect(screen.getByRole('alert')).toHaveTextContent(/at least 1/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

