import type { BookingItem } from '../types/booking.types';
import { formatCurrency, formatEventDate } from '../utils/formatters';

interface BookingCardProps {
  booking: BookingItem;
  now?: Date;
  isCancelling: boolean;
  errorMessage?: string;
  onCancel: (bookingId: string) => void;
}

function getCancellationState(booking: BookingItem, now: Date) {
  const isConfirmed = booking.status === 'CONFIRMED';
  const startsAtMs = booking.event?.startsAt
    ? new Date(booking.event.startsAt).getTime()
    : Number.NaN;
  const hasValidStart = !Number.isNaN(startsAtMs);
  const isUpcoming = hasValidStart && startsAtMs > now.getTime();
  const canCancel = isConfirmed && isUpcoming;

  let ineligibleReason = '';
  if (!isConfirmed) {
    ineligibleReason = 'Already Cancelled';
  } else if (!isUpcoming) {
    ineligibleReason = hasValidStart
      ? 'Event Started — Cannot Cancel'
      : 'Cancellation Unavailable';
  }

  return { isConfirmed, canCancel, ineligibleReason };
}

function BookingCardHeader({
  booking,
  isConfirmed,
}: {
  booking: BookingItem;
  isConfirmed: boolean;
}) {
  const badgeClass = isConfirmed
    ? 'rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800'
    : 'rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700';

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {booking.event?.eventCode && (
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
              {booking.event.eventCode}
            </span>
          )}
          <span className={badgeClass}>{booking.status}</span>
        </div>
        <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
          {booking.event?.name ?? `Event ${booking.eventId}`}
        </h2>
        {booking.event?.venue && (
          <p className="mt-0.5 text-sm text-slate-600">{booking.event.venue}</p>
        )}
      </div>
      <div className="text-right">
        <p className="text-xs font-medium text-slate-500">Total Paid</p>
        <p className="text-lg font-bold text-slate-900">{formatCurrency(booking.totalPrice)}</p>
      </div>
    </div>
  );
}

function BookingDetailsGrid({ booking }: { booking: BookingItem }) {
  return (
    <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
      <div>
        <dt className="text-xs font-medium text-slate-500">Tickets</dt>
        <dd className="mt-0.5 font-semibold text-slate-800">
          {booking.ticketsCount} {booking.ticketsCount === 1 ? 'ticket' : 'tickets'}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-slate-500">Event Starts</dt>
        <dd className="mt-0.5 text-slate-800">
          {booking.event?.startsAt ? formatEventDate(booking.event.startsAt) : 'TBD'}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-slate-500">Booked At</dt>
        <dd className="mt-0.5 text-slate-800">{formatEventDate(booking.bookedAt)}</dd>
      </div>
    </dl>
  );
}

function BookingCardFooter({
  bookingId,
  canCancel,
  isCancelling,
  ineligibleReason,
  onCancel,
}: {
  bookingId: string;
  canCancel: boolean;
  isCancelling: boolean;
  ineligibleReason: string;
  onCancel: (bookingId: string) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
      <span className="font-mono text-xs text-slate-500">Ref: {bookingId}</span>
      {canCancel ? (
        <button
          type="button"
          disabled={isCancelling}
          onClick={() => onCancel(bookingId)}
          aria-label={`Cancel booking ${bookingId}`}
          className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-1.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isCancelling ? 'Cancelling...' : 'Cancel Booking'}
        </button>
      ) : (
        <span className="text-xs font-medium text-slate-500">{ineligibleReason}</span>
      )}
    </div>
  );
}

export function BookingCard({
  booking,
  now = new Date(),
  isCancelling,
  errorMessage,
  onCancel,
}: BookingCardProps) {
  const { isConfirmed, canCancel, ineligibleReason } = getCancellationState(booking, now);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <BookingCardHeader booking={booking} isConfirmed={isConfirmed} />
      <BookingDetailsGrid booking={booking} />
      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
        >
          {errorMessage}
        </div>
      )}
      <BookingCardFooter
        bookingId={booking.id}
        canCancel={canCancel}
        isCancelling={isCancelling}
        ineligibleReason={ineligibleReason}
        onCancel={onCancel}
      />
    </article>
  );
}
