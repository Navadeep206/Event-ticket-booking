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

export function BookTicketsControl({
  event,
  now = new Date(),
  onBookingSuccess,
}: BookTicketsControlProps) {
  const { isAuthenticated, token } = useAuth();
  const [ticketsInput, setTicketsInput] = useState('1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const startsAtMs = new Date(event.startsAt).getTime();
  const isStarted = !Number.isNaN(startsAtMs) && startsAtMs <= now.getTime();
  const isSoldOut = !isStarted && event.availableSeats <= 0;
  const isDisabled = isStarted || isSoldOut;

  if (isDisabled) {
    const reasonLabel = isStarted ? 'Event Started' : 'Sold Out';
    const helperText = isStarted ? 'Event has already started' : 'No seats remaining';
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500">{helperText}</span>
        <button
          type="button"
          disabled
          aria-label={`Book ${event.name} (${reasonLabel})`}
          className="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-500"
        >
          Book
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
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

  const parsedTickets = Number(ticketsInput);
  const isValidCount =
    Number.isInteger(parsedTickets) &&
    parsedTickets >= 1 &&
    parsedTickets <= event.availableSeats;
  const estimatedTotal = isValidCount
    ? Math.round(event.ticketPrice * parsedTickets * 100) / 100
    : null;

  async function handleSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setErrorMessage(null);

    if (!Number.isInteger(parsedTickets) || parsedTickets < 1) {
      setErrorMessage('Enter a whole number of tickets (at least 1).');
      return;
    }

    if (parsedTickets > event.availableSeats) {
      setErrorMessage(`Only ${event.availableSeats} seats are available.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const booking = await bookEventTickets(event.id, parsedTickets, token);
      onBookingSuccess(booking);
      setTicketsInput('1');
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to complete booking. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const inputId = `tickets-${event.id}`;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700">
            Tickets
          </label>
          <input
            id={inputId}
            name="tickets"
            type="number"
            min={1}
            max={event.availableSeats}
            step={1}
            value={ticketsInput}
            onChange={(e) => setTicketsInput(e.target.value)}
            className="mt-1 w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="text-right">
          {estimatedTotal !== null && (
            <p className="mb-1 text-xs font-medium text-slate-600">
              Total:{' '}
              <span className="font-semibold text-slate-900">
                {formatCurrency(estimatedTotal)}
              </span>
            </p>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            aria-label={`Book ${event.name}`}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Booking...' : 'Book'}
          </button>
        </div>
      </div>

      {errorMessage && (
        <p role="alert" className="text-xs font-medium text-rose-700">
          {errorMessage}
        </p>
      )}
    </form>
  );
}
