import { useCallback, useEffect, useState } from 'react';
import { addEventSeats } from '../api/bookings.api';
import { ApiError } from '../api/client';
import {
  createEvent,
  deleteEvent,
  fetchAdminEvents,
  updateEvent,
} from '../api/events.api';
import type { CreateEventPayload, EventItem } from '../types/event.types';

export function sortEventsByStart(items: EventItem[]): EventItem[] {
  return [...items].sort(
    (a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime(),
  );
}

export function useAdminEventsLoader(token: string | null) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadEvents = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        setEvents(sortEventsByStart(await fetchAdminEvents(token, signal)));
      } catch (error) {
        if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setLoadError(
          error instanceof ApiError ? error.message : 'Unable to load events for management.',
        );
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadEvents(controller.signal);
    return () => controller.abort();
  }, [loadEvents]);

  return { events, setEvents, isLoading, loadError, loadEvents };
}

export async function runAdminFormSave(
  payload: CreateEventPayload,
  editingEvent: EventItem | null,
  token: string | null,
  setEvents: React.Dispatch<React.SetStateAction<EventItem[]>>,
  setEditingEvent: (ev: EventItem | null) => void,
  setStatusMessage: (msg: string | null) => void,
): Promise<void> {
  setStatusMessage(null);
  const saved = editingEvent
    ? await updateEvent(editingEvent.id, payload, token)
    : await createEvent(payload, token);
  setEvents((prev) =>
    sortEventsByStart(
      editingEvent ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved],
    ),
  );
  if (editingEvent) setEditingEvent(null);
  setStatusMessage(`${editingEvent ? 'Updated' : 'Created'} event ${saved.eventCode} (${saved.name}).`);
}

export async function runAdminEventDelete(
  eventId: string,
  editingEvent: EventItem | null,
  token: string | null,
  setDeletingId: (id: string | null) => void,
  setEvents: React.Dispatch<React.SetStateAction<EventItem[]>>,
  setEditingEvent: (ev: EventItem | null) => void,
  setStatusMessage: (msg: string | null) => void,
): Promise<void> {
  setDeletingId(eventId);
  setStatusMessage(null);
  try {
    await deleteEvent(eventId, token);
    setEvents((prev) => prev.filter((item) => item.id !== eventId));
    if (editingEvent?.id === eventId) setEditingEvent(null);
    setStatusMessage('Event deleted successfully.');
  } finally {
    setDeletingId(null);
  }
}

export async function runAdminAddSeats(
  eventId: string,
  seats: number,
  editingEvent: EventItem | null,
  token: string | null,
  setEvents: React.Dispatch<React.SetStateAction<EventItem[]>>,
  setEditingEvent: (ev: EventItem | null) => void,
  setStatusMessage: (msg: string | null) => void,
): Promise<void> {
  setStatusMessage(null);
  const updated = await addEventSeats(eventId, seats, token);
  setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  if (editingEvent?.id === updated.id) setEditingEvent(updated);
  const unit = seats === 1 ? 'seat' : 'seats';
  setStatusMessage(
    `Added ${seats} ${unit} to ${updated.name} (now ${updated.availableSeats} available).`,
  );
}
