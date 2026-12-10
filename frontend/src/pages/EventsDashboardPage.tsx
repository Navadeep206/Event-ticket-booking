import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { fetchUpcomingEvents, searchEvents } from '../api/events.api';
import { BookTicketsControl } from '../components/BookTicketsControl';
import { EventCard } from '../components/EventCard';
import {
  EventSearchFilterBar,
  INITIAL_EVENT_FILTER_VALUES,
  type EventFilterFormValues,
} from '../components/EventSearchFilterBar';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import { formatCurrency } from '../utils/formatters';

interface EventsDashboardPageProps {
  now?: Date;
}

function hasActiveFilters(values: EventFilterFormValues): boolean {
  return Object.values(values).some((val) => val.trim().length > 0);
}

function validateFilterRanges(values: EventFilterFormValues): string | null {
  if (values.from && values.to && values.from > values.to) {
    return 'From Date must not be after To Date.';
  }

  const hasMin = values.minPrice.trim() !== '';
  const hasMax = values.maxPrice.trim() !== '';
  if (hasMin && Number(values.minPrice) < 0) {
    return 'Minimum price must be zero or greater.';
  }
  if (hasMax && Number(values.maxPrice) < 0) {
    return 'Maximum price must be zero or greater.';
  }
  if (hasMin && hasMax && Number(values.minPrice) > Number(values.maxPrice)) {
    return 'Min Price must not exceed Max Price.';
  }

  return null;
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
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to load upcoming events. Please try again.',
      );
    } finally {
      setIsLoading(false);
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
        error instanceof ApiError
          ? error.message
          : 'Unable to search events. Please try again.',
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
          ? {
              ...ev,
              availableSeats: Math.max(0, ev.availableSeats - booking.ticketsCount),
            }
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
        <div
          role="status"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <div>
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
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/bookings"
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              View My Bookings
            </Link>
            <button
              type="button"
              onClick={() => setLatestBooking(null)}
              className="text-xs font-medium text-emerald-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => void (appliedFiltered ? handleApplyFilters() : loadUpcoming())}
            className="rounded-md bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm"
        >
          Loading upcoming events...
        </div>
      ) : events.length === 0 && !errorMessage ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700">
            {appliedFiltered
              ? 'No upcoming events match your search filters.'
              : 'No upcoming events are scheduled right now.'}
          </p>
          {appliedFiltered && (
            <button
              type="button"
              onClick={() => void handleResetFilters()}
              className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Clear Filters
            </button>
          )}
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
