import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { bookEventTickets } from '../api/bookings.api';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { BookingItem } from '../types/booking.types';
import type { EventItem } from '../types/event.types';
import { formatCurrency } from '../utils/formatters';

interface BookTicketsControlProps {
  event: EventItem;
  now?: Date;
  onBookingSuccess: (booking: BookingItem) => void;
}

function DisabledBookingState({ eventName, isStarted }: { eventName: string; isStarted: boolean }) {
  const reasonLabel = isStarted ? 'Event Started' : 'Sold Out';
  const helperText = isStarted ? 'Event has already started' : 'No seats remaining';
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-slate-500">{helperText}</span>
      <button
        type="button"
        disabled
        aria-label={`Book ${eventName} (${reasonLabel})`}
        className="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500"
      >
        Book
      </button>
    </div>
  );
}

function UnauthenticatedBookingPrompt() {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs text-slate-600">Sign in to reserve seats</span>
      <Link
        to="/login"
        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
      >
        Login to Book
      </Link>
    </div>
  );
}

function validateTicketCount(tickets: number, availableSeats: number): string | null {
  if (!Number.isInteger(tickets) || tickets < 1) {
    return 'Enter a whole number of tickets (at least 1).';
  }
  if (tickets > availableSeats) {
    return `Only ${availableSeats} seats are available.`;
  }
  return null;
}

function TicketTotalAndButton({
  eventName,
  estimatedTotal,
  isSubmitting,
}: {
  eventName: string;
  estimatedTotal: number | null;
  isSubmitting: boolean;
}) {
  return (
    <div className="text-right">
      {estimatedTotal !== null && (
        <p className="mb-1 text-xs font-medium text-slate-600">
          Total: <span className="font-semibold text-slate-900">{formatCurrency(estimatedTotal)}</span>
        </p>
      )}
      <button
        type="submit"
        disabled={isSubmitting}
        aria-label={`Book ${eventName}`}
        className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? 'Booking...' : 'Book'}
      </button>
    </div>
  );
}

function BookTicketsForm({
  event, ticketsInput, estimatedTotal, isSubmitting, errorMessage, onTicketsChange, onSubmit,
}: {
  event: EventItem; ticketsInput: string; estimatedTotal: number | null;
  isSubmitting: boolean; errorMessage: string | null;
  onTicketsChange: (value: string) => void; onSubmit: (formEvent: FormEvent<HTMLFormElement>) => void;
}) {
  const inputId = `tickets-${event.id}`;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700">Tickets</label>
          <input
            id={inputId}
            name="tickets"
            type="number"
            min={1}
            max={event.availableSeats}
            step={1}
            value={ticketsInput}
            onChange={(e) => {
              const nextValue = e.target.value;
              const requested = Number(nextValue);
              onTicketsChange(
                Number.isInteger(requested) && requested > event.availableSeats
                  ? String(event.availableSeats)
                  : nextValue,
              );
            }}
            className="mt-1 w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
        <TicketTotalAndButton eventName={event.name} estimatedTotal={estimatedTotal} isSubmitting={isSubmitting} />
      </div>
      {errorMessage && <p role="alert" className="text-xs font-medium text-rose-700">{errorMessage}</p>}
    </form>
  );
}

function useTicketBookingSubmit(
  event: EventItem,
  token: string | null,
  onBookingSuccess: (booking: BookingItem) => void,
) {
  const [ticketsInput, setTicketsInput] = useState('1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const parsedTickets = Number(ticketsInput);
  const validationError = validateTicketCount(parsedTickets, event.availableSeats);
  const estimatedTotal =
    validationError === null ? Math.round(event.ticketPrice * parsedTickets * 100) / 100 : null;

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setErrorMessage(null);
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }
    setIsSubmitting(true);
    try {
      const booking = await bookEventTickets(event.id, parsedTickets, token);
      onBookingSuccess(booking);
      setTicketsInput('1');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Unable to complete booking. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return { ticketsInput, setTicketsInput, estimatedTotal, isSubmitting, errorMessage, handleSubmit };
}

export function BookTicketsControl({
  event,
  now = new Date(),
  onBookingSuccess,
}: BookTicketsControlProps) {
  const { isAuthenticated, token } = useAuth();
  const state = useTicketBookingSubmit(event, token, onBookingSuccess);
  const startsAtMs = new Date(event.startsAt).getTime();
  const isStarted = !Number.isNaN(startsAtMs) && startsAtMs <= now.getTime();
  if (isStarted || event.availableSeats <= 0) {
    return <DisabledBookingState eventName={event.name} isStarted={isStarted} />;
  }
  if (!isAuthenticated) {
    return <UnauthenticatedBookingPrompt />;
  }

  return (
    <BookTicketsForm
      event={event}
      ticketsInput={state.ticketsInput}
      estimatedTotal={state.estimatedTotal}
      isSubmitting={state.isSubmitting}
      errorMessage={state.errorMessage}
      onTicketsChange={state.setTicketsInput}
      onSubmit={state.handleSubmit}
    />
  );
}
