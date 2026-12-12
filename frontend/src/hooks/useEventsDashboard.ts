import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { ApiError } from '../api/client';
import { fetchUpcomingEvents, searchEvents } from '../api/events.api';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import {
  INITIAL_EVENT_FILTER_VALUES,
  hasActiveFilters,
  validateFilterRanges,
  type EventFilterFormValues,
} from '../utils/eventFilters';

const MAX_TIMEOUT_MS = 2_147_483_647;

function useAutoExpireEvents(
  events: EventItem[],
  setEvents: Dispatch<SetStateAction<EventItem[]>>,
): void {
  useEffect(() => {
    const nowMs = Date.now();
    const upcomingMs = events
      .map((ev) => new Date(ev.startsAt).getTime())
      .filter((ms) => !Number.isNaN(ms) && ms > nowMs);
    if (upcomingMs.length === 0) return undefined;

    const delayMs = Math.min(Math.min(...upcomingMs) - nowMs + 50, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => {
      const cutoff = Date.now();
      setEvents((prev) =>
        prev.filter((ev) => {
          const ms = new Date(ev.startsAt).getTime();
          return Number.isNaN(ms) || ms > cutoff;
        }),
      );
    }, delayMs);

    return () => clearTimeout(timer);
  }, [events, setEvents]);
}

function isAborted(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted || (error instanceof DOMException && error.name === 'AbortError'));
}

export async function runFilterSearch(
  filters: EventFilterFormValues,
  callbacks: {
    loadUpcoming: () => Promise<void>;
    setIsLoading: (val: boolean) => void;
    setErrorMessage: (msg: string | null) => void;
    setAppliedFiltered: (val: boolean) => void;
    setEvents: (items: EventItem[]) => void;
  },
): Promise<void> {
  const rangeError = validateFilterRanges(filters);
  if (rangeError) {
    callbacks.setErrorMessage(rangeError);
    return;
  }
  if (!hasActiveFilters(filters)) {
    await callbacks.loadUpcoming();
    return;
  }
  callbacks.setIsLoading(true);
  callbacks.setErrorMessage(null);
  callbacks.setAppliedFiltered(true);
  try {
    callbacks.setEvents(await searchEvents(filters));
  } catch (error) {
    callbacks.setErrorMessage(
      error instanceof ApiError ? error.message : 'Unable to search events. Please try again.',
    );
  } finally {
    callbacks.setIsLoading(false);
  }
}

function useUpcomingLoader(
  setEvents: Dispatch<SetStateAction<EventItem[]>>,
  setIsLoading: Dispatch<SetStateAction<boolean>>,
  setErrorMessage: Dispatch<SetStateAction<string | null>>,
  setAppliedFiltered: Dispatch<SetStateAction<boolean>>,
) {
  const loadUpcoming = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    setAppliedFiltered(false);
    try {
      setEvents(await fetchUpcomingEvents(signal));
    } catch (error) {
      if (isAborted(error, signal)) return;
      setErrorMessage(error instanceof ApiError ? error.message : 'Unable to load upcoming events. Please try again.');
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, [setAppliedFiltered, setErrorMessage, setEvents, setIsLoading]);

  useEffect(() => {
    const controller = new AbortController();
    void loadUpcoming(controller.signal);
    return () => controller.abort();
  }, [loadUpcoming]);

  return loadUpcoming;
}

export function useEventsDashboard() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventFilterFormValues>(INITIAL_EVENT_FILTER_VALUES);
  const [appliedFiltered, setAppliedFiltered] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestBooking, setLatestBooking] = useState<BookingItem | null>(null);

  useAutoExpireEvents(events, setEvents);
  const loadUpcoming = useUpcomingLoader(setEvents, setIsLoading, setErrorMessage, setAppliedFiltered);

  return {
    events, setEvents, filters, setFilters, appliedFiltered, setAppliedFiltered,
    isLoading, setIsLoading, errorMessage, setErrorMessage,
    latestBooking, setLatestBooking, loadUpcoming,
  };
}
