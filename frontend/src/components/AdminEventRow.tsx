import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { EventItem } from '../types/event.types';
import { formatCurrency, formatEventDate } from '../utils/formatters';

interface AdminEventRowProps {
  event: EventItem;
  isDeleting: boolean;
  onEdit: (event: EventItem) => void;
  onDelete: (eventId: string) => Promise<void>;
  onAddSeats: (eventId: string, seats: number) => Promise<void>;
}

export function AdminEventRow({
  event,
  isDeleting,
  onEdit,
  onDelete,
  onAddSeats,
}: AdminEventRowProps) {
  const [seatsInput, setSeatsInput] = useState('10');
  const [isAddingSeats, setIsAddingSeats] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  async function handleAddSeatsSubmit(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    setRowError(null);

    const seats = Number(seatsInput);
    if (seatsInput.trim() === '' || !Number.isInteger(seats) || seats < 1) {
      setRowError('Seats to add must be a whole number of at least 1.');
      return;
    }

    setIsAddingSeats(true);
    try {
      await onAddSeats(event.id, seats);
    } catch (error) {
      setRowError(
        error instanceof ApiError
          ? error.message
          : 'Unable to add seats. Please try again.',
      );
    } finally {
      setIsAddingSeats(false);
    }
  }

  async function handleDeleteClick() {
    setRowError(null);
    try {
      await onDelete(event.id);
    } catch (error) {
      setRowError(
        error instanceof ApiError
          ? error.message
          : 'Unable to delete event. Please try again.',
      );
    }
  }

  const seatsInputId = `add-seats-${event.id}`;
  const isPastEvent = new Date(event.startsAt).getTime() <= Date.now();

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
              {event.eventCode}
            </span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              {event.category}
            </span>
            {isPastEvent && (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                Past Event
              </span>
            )}
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-900">{event.name}</h3>
          <p className="mt-0.5 text-sm text-slate-600">
            {event.venue} · {formatEventDate(event.startsAt)}
          </p>
          <p className="mt-1 text-sm font-medium text-slate-800">
            {formatCurrency(event.ticketPrice)} ·{' '}
            <span className="text-emerald-700">{event.availableSeats} available seats</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(event)}
            aria-label={`Edit ${event.name}`}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Edit
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={() => void handleDeleteClick()}
            aria-label={`Delete ${event.name}`}
            className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      <form
        onSubmit={handleAddSeatsSubmit}
        noValidate
        className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4"
      >
        <div>
          <label htmlFor={seatsInputId} className="block text-xs font-semibold text-slate-700">
            Add Seats
          </label>
          <input
            id={seatsInputId}
            type="number"
            min={1}
            step={1}
            value={seatsInput}
            onChange={(e) => setSeatsInput(e.target.value)}
            aria-label={`Seats to add for ${event.name}`}
            className="mt-1 w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
        <button
          type="submit"
          disabled={isAddingSeats}
          aria-label={`Add seats to ${event.name}`}
          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isAddingSeats ? 'Adding...' : 'Add Seats'}
        </button>
      </form>

      {rowError && (
        <p role="alert" className="mt-3 text-xs font-medium text-rose-700">
          {rowError}
        </p>
      )}
    </article>
  );
}

