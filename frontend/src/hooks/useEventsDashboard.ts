import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { fetchUpcomingEvents, searchEvents } from '../api/events.api';
import {
  INITIAL_EVENT_FILTER_VALUES,
  type EventFilterFormValues,
} from '../components/EventSearchFilterBar';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import { hasActiveFilters, validateFilterRanges } from '../utils/eventFilters';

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

export function useEventsDashboard() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventFilterFormValues>(INITIAL_EVENT_FILTER_VALUES);
  const [appliedFiltered, setAppliedFiltered] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [latestBooking, setLatestBooking] = useState<BookingItem | null>(null);

  const loadUpcoming = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMessage(null);
    setAppliedFiltered(false);
    try {
      setEvents(await fetchUpcomingEvents(signal));
    } catch (error) {
      if (isAborted(error, signal)) return;
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to load upcoming events. Please try again.',
      );
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadUpcoming(controller.signal);
    return () => controller.abort();
  }, [loadUpcoming]);

  return {
    events, setEvents, filters, setFilters, appliedFiltered, setAppliedFiltered,
    isLoading, setIsLoading, errorMessage, setErrorMessage,
    latestBooking, setLatestBooking, loadUpcoming,
  };
}
