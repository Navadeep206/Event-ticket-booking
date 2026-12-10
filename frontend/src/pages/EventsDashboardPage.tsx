import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { fetchUpcomingEvents, searchEvents } from '../api/events.api';
import { BookTicketsControl } from '../components/BookTicketsControl';
import { EventCard } from '../components/EventCard';
import {
  EventSearchFilterBar,
  INITIAL_EVENT_FILTER_VALUES,
  type EventFilterFormValues,
} from '../components/EventSearchFilterBar';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBanner,
} from '../components/FeedbackStates';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import { hasActiveFilters, validateFilterRanges } from '../utils/eventFilters';
import { formatCurrency } from '../utils/formatters';

interface EventsDashboardPageProps {
  now?: Date;
}

export function EventsDashboardPage({ now }: EventsDashboardPageProps = {}) {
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
      const items = await fetchUpcomingEvents(signal);
      setEvents(items);
    } catch (error) {
      if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        return;
      }
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to load upcoming events. Please try again.',
      );
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadUpcoming(controller.signal);
    return () => controller.abort();
  }, [loadUpcoming]);

  async function handleApplyFilters() {
    const rangeError = validateFilterRanges(filters);
    if (rangeError) {
      setErrorMessage(rangeError);
      return;
    }

    if (!hasActiveFilters(filters)) {
      await loadUpcoming();
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setAppliedFiltered(true);

    try {
      const items = await searchEvents(filters);
      setEvents(items);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Unable to search events. Please try again.',
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleResetFilters() {
    setFilters(INITIAL_EVENT_FILTER_VALUES);
    await loadUpcoming();
  }

  function handleBookingSuccess(booking: BookingItem) {
    setLatestBooking(booking);
    setEvents((prevEvents) =>
      prevEvents.map((ev) =>
        ev.id === booking.eventId
          ? { ...ev, availableSeats: Math.max(0, ev.availableSeats - booking.ticketsCount) }
          : ev,
      ),
    );
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Upcoming Events
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Event Ticket Booking System
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Browse upcoming concerts, conferences, sports, and theatre events or filter by venue,
          category, dates, and price.
        </p>
      </div>

      <EventSearchFilterBar
        values={filters}
        isLoading={isLoading}
        onChange={setFilters}
        onApply={() => void handleApplyFilters()}
        onReset={() => void handleResetFilters()}
      />

      {latestBooking && (
        <StatusBanner
          className="mt-6"
          actionTo="/bookings"
          actionLabel="View My Bookings"
          onDismiss={() => setLatestBooking(null)}
        >
          <p className="font-semibold">
            Booking confirmed! Reference:{' '}
            <span className="font-mono">{latestBooking.id}</span> ({latestBooking.status})
          </p>
          <p className="mt-0.5 text-xs text-emerald-800">
            Booked {latestBooking.ticketsCount}{' '}
            {latestBooking.ticketsCount === 1 ? 'ticket' : 'tickets'}
            {latestBooking.event ? ` for ${latestBooking.event.name}` : ''} — Total:{' '}
            {formatCurrency(latestBooking.totalPrice)}
          </p>
        </StatusBanner>
      )}

      {errorMessage && (
        <ErrorBanner
          message={errorMessage}
          onRetry={() => void (appliedFiltered ? handleApplyFilters() : loadUpcoming())}
          className="mt-6"
        />
      )}

      {isLoading ? (
        <div className="mt-8">
          <LoadingState message="Loading upcoming events..." />
        </div>
      ) : events.length === 0 && !errorMessage ? (
        <div className="mt-8">
          <EmptyState
            message={
              appliedFiltered
                ? 'No upcoming events match your search filters.'
                : 'No upcoming events are scheduled right now.'
            }
            actionLabel={appliedFiltered ? 'Clear Filters' : undefined}
            onAction={appliedFiltered ? () => void handleResetFilters() : undefined}
          />
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              now={now}
              actionSlot={
                <BookTicketsControl
                  event={event}
                  now={now}
                  onBookingSuccess={handleBookingSuccess}
                />
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
