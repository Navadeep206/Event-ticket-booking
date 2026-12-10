import type { ReactNode } from 'react';
import type { EventItem } from '../types/event.types';
import { formatCurrency, formatEventDate } from '../utils/formatters';

interface EventCardProps {
  event: EventItem;
  now?: Date;
  actionSlot?: ReactNode;
}

function AvailabilityStatus({
  isStarted,
  isSoldOut,
  availableSeats,
}: {
  isStarted: boolean;
  isSoldOut: boolean;
  availableSeats: number;
}) {
  if (isStarted) {
    return (
      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
        Started / Past
      </span>
    );
  }
  if (isSoldOut) {
    return (
      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-800">
        Sold Out
      </span>
    );
  }
  return <span className="font-medium text-emerald-700">{availableSeats} seats left</span>;
}

function EventDetailsList({
  event,
  isStarted,
  isSoldOut,
}: {
  event: EventItem;
  isStarted: boolean;
  isSoldOut: boolean;
}) {
  return (
    <dl className="mt-3 space-y-1.5 text-sm text-slate-600">
      <div className="flex items-center justify-between gap-2">
        <dt className="font-medium text-slate-500">Venue</dt>
        <dd className="text-right font-medium text-slate-800">{event.venue}</dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="font-medium text-slate-500">Starts</dt>
        <dd className="text-right text-slate-800">{formatEventDate(event.startsAt)}</dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="font-medium text-slate-500">Price</dt>
        <dd className="text-right font-semibold text-slate-900">
          {formatCurrency(event.ticketPrice)}
        </dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="font-medium text-slate-500">Availability</dt>
        <dd className="text-right">
          <AvailabilityStatus
            isStarted={isStarted}
            isSoldOut={isSoldOut}
            availableSeats={event.availableSeats}
          />
        </dd>
      </div>
    </dl>
  );
}

export function EventCard({ event, now = new Date(), actionSlot }: EventCardProps) {
  const startsAtMs = new Date(event.startsAt).getTime();
  const isStarted = !Number.isNaN(startsAtMs) && startsAtMs <= now.getTime();
  const isSoldOut = !isStarted && event.availableSeats <= 0;
  const fallbackMessage = isStarted
    ? 'Booking closed for started events'
    : isSoldOut
      ? 'Currently sold out'
      : 'Ticket booking opens in Phase 09';

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            {event.category}
          </span>
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
            {event.eventCode}
          </span>
        </div>
        <h2 className="mt-3 text-lg font-bold tracking-tight text-slate-900">{event.name}</h2>
        <EventDetailsList event={event} isStarted={isStarted} isSoldOut={isSoldOut} />
      </div>
      <div className="mt-5 border-t border-slate-100 pt-4">
        {actionSlot ?? <p className="text-xs font-medium text-slate-500">{fallbackMessage}</p>}
      </div>
    </article>
  );
}
