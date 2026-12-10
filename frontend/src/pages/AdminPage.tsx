import { useCallback, useEffect, useState } from 'react';
import { addEventSeats } from '../api/bookings.api';
import { ApiError } from '../api/client';
import {
  createEvent,
  deleteEvent,
  fetchAdminEvents,
  updateEvent,
} from '../api/events.api';
import { AdminEventForm } from '../components/AdminEventForm';
import { AdminEventRow } from '../components/AdminEventRow';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBanner,
} from '../components/FeedbackStates';
import { useAuth } from '../context/AuthContext';
import type { CreateEventPayload, EventItem } from '../types/event.types';

function sortEventsByStart(items: EventItem[]): EventItem[] {
  return [...items].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );
}

export function AdminPage() {
  const { token } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const loadEvents = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const items = await fetchAdminEvents(token, signal);
      setEvents(sortEventsByStart(items));
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        return;
      }
      setLoadError(
        error instanceof ApiError ? error.message : 'Unable to load events for management.',
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    void loadEvents(controller.signal);
    return () => controller.abort();
  }, [loadEvents]);

  async function handleFormSubmit(payload: CreateEventPayload) {
    setStatusMessage(null);
    if (editingEvent) {
      const updated = await updateEvent(editingEvent.id, payload, token);
      setEvents((prev) =>
        sortEventsByStart(prev.map((item) => (item.id === updated.id ? updated : item))),
      );
      setEditingEvent(null);
      setStatusMessage(`Updated event ${updated.eventCode} (${updated.name}).`);
      return;
    }

    const created = await createEvent(payload, token);
    setEvents((prev) => sortEventsByStart([...prev, created]));
    setStatusMessage(`Created event ${created.eventCode} (${created.name}).`);
  }

  async function handleDeleteEvent(eventId: string) {
    setDeletingId(eventId);
    setStatusMessage(null);
    try {
      await deleteEvent(eventId, token);
      setEvents((prev) => prev.filter((item) => item.id !== eventId));
      if (editingEvent?.id === eventId) {
        setEditingEvent(null);
      }
      setStatusMessage('Event deleted successfully.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAddSeats(eventId: string, seats: number) {
    setStatusMessage(null);
    const updated = await addEventSeats(eventId, seats, token);
    setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    if (editingEvent?.id === updated.id) {
      setEditingEvent(updated);
    }
    setStatusMessage(
      `Added ${seats} ${seats === 1 ? 'seat' : 'seats'} to ${updated.name} (now ${
        updated.availableSeats
      } available).`,
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
          Administration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Admin Console
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create new events, update event details, remove events, and allocate additional seats.
        </p>
      </div>

      {statusMessage && (
        <StatusBanner className="mb-6" onDismiss={() => setStatusMessage(null)}>
          <span>{statusMessage}</span>
        </StatusBanner>
      )}

      <AdminEventForm
        key={editingEvent?.id ?? 'new'}
        editingEvent={editingEvent}
        onSubmit={handleFormSubmit}
        onCancelEdit={() => setEditingEvent(null)}
      />

      <div className="mt-8">
        <h2 className="mb-4 text-lg font-bold text-slate-900">Manage Events</h2>

        {loadError && (
          <ErrorBanner
            message={loadError}
            onRetry={() => void loadEvents()}
            className="mb-4"
          />
        )}

        {isLoading ? (
          <LoadingState message="Loading manageable events..." />
        ) : events.length === 0 && !loadError ? (
          <EmptyState message="No upcoming events found. Create one above to get started." />
        ) : (
          <div className="space-y-4">
            {events.map((event) => (
              <AdminEventRow
                key={event.id}
                event={event}
                isDeleting={deletingId === event.id}
                onEdit={(selected) => setEditingEvent(selected)}
                onDelete={handleDeleteEvent}
                onAddSeats={handleAddSeats}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
