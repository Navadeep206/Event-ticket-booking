import { BookTicketsControl } from '../components/BookTicketsControl';
import { EventCard } from '../components/EventCard';
import { EventSearchFilterBar } from '../components/EventSearchFilterBar';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBanner,
} from '../components/FeedbackStates';
import { runFilterSearch, useEventsDashboard } from '../hooks/useEventsDashboard';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import { INITIAL_EVENT_FILTER_VALUES } from '../utils/eventFilters';
import { formatCurrency } from '../utils/formatters';

function DashboardHeader() {
  return (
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
  );
}

function BookingConfirmedBanner({
  booking,
  onDismiss,
}: {
  booking: BookingItem;
  onDismiss: () => void;
}) {
  return (
    <StatusBanner
      className="mt-6"
      actionTo="/bookings"
      actionLabel="View My Bookings"
      onDismiss={onDismiss}
    >
      <p className="font-semibold">
        Booking confirmed! Reference: <span className="font-mono">{booking.id}</span> (
        {booking.status})
      </p>
      <p className="mt-0.5 text-xs text-emerald-800">
        Booked {booking.ticketsCount} {booking.ticketsCount === 1 ? 'ticket' : 'tickets'}
        {booking.event ? ` for ${booking.event.name}` : ''} — Total:{' '}
        {formatCurrency(booking.totalPrice)}
      </p>
    </StatusBanner>
  );
}

function EventCardGrid({
  events,
  now,
  onBookingSuccess,
}: {
  events: EventItem[];
  now?: Date;
  onBookingSuccess: (booking: BookingItem) => void;
}) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          now={now}
          actionSlot={
            <BookTicketsControl event={event} now={now} onBookingSuccess={onBookingSuccess} />
          }
        />
      ))}
    </div>
  );
}

interface EventsResultsSectionProps {
  events: EventItem[];
  isLoading: boolean;
  errorMessage: string | null;
  appliedFiltered: boolean;
  now?: Date;
  onReset: () => void;
  onBookingSuccess: (booking: BookingItem) => void;
}

function EventsResultsSection({
  events, isLoading, errorMessage, appliedFiltered, now, onReset, onBookingSuccess,
}: EventsResultsSectionProps) {
  if (isLoading) {
    return (
      <div className="mt-8">
        <LoadingState message="Loading upcoming events..." />
      </div>
    );
  }
  if (events.length === 0 && !errorMessage) {
    const emptyMsg = appliedFiltered
      ? 'No upcoming events match your search filters.'
      : 'No upcoming events are scheduled right now.';
    return (
      <div className="mt-8">
        <EmptyState
          message={emptyMsg}
          actionLabel={appliedFiltered ? 'Clear Filters' : undefined}
          onAction={appliedFiltered ? onReset : undefined}
        />
      </div>
    );
  }
  return <EventCardGrid events={events} now={now} onBookingSuccess={onBookingSuccess} />;
}

function decrementEventSeats(events: EventItem[], booking: BookingItem): EventItem[] {
  return events.map((ev) =>
    ev.id === booking.eventId
      ? { ...ev, availableSeats: Math.max(0, ev.availableSeats - booking.ticketsCount) }
      : ev,
  );
}

export function EventsDashboardPage({ now }: { now?: Date } = {}) {
  const s = useEventsDashboard();
  const applyFilters = () => void runFilterSearch(s.filters, s);
  const resetFilters = () => {
    s.setFilters(INITIAL_EVENT_FILTER_VALUES);
    void s.loadUpcoming();
  };
  const onBookingSuccess = (booking: BookingItem) => {
    s.setLatestBooking(booking);
    s.setEvents((prev) => decrementEventSeats(prev, booking));
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <DashboardHeader />
      <EventSearchFilterBar
        values={s.filters} isLoading={s.isLoading}
        onChange={s.setFilters} onApply={applyFilters} onReset={resetFilters}
      />
      {s.latestBooking && (
        <BookingConfirmedBanner booking={s.latestBooking} onDismiss={() => s.setLatestBooking(null)} />
      )}
      {s.errorMessage && (
        <ErrorBanner
          message={s.errorMessage} onRetry={() => (s.appliedFiltered ? applyFilters() : void s.loadUpcoming())} className="mt-6"
        />
      )}
      <EventsResultsSection
        events={s.events} isLoading={s.isLoading} errorMessage={s.errorMessage}
        appliedFiltered={s.appliedFiltered} now={now} onReset={resetFilters} onBookingSuccess={onBookingSuccess}
      />
    </section>
  );
}
