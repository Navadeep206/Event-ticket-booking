import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { EventItem } from '../types/event.types';
import { formatCurrency, formatEventDate } from '../utils/formatters';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminEventRowProps {
  event: EventItem;
  isDeleting: boolean;
  onEdit: (event: EventItem) => void;
  onDelete: (eventId: string) => Promise<void>;
  onAddSeats: (eventId: string, seats: number) => Promise<void>;
}

function AdminEventBadges({
  eventCode,
  category,
  isPastEvent,
}: {
  eventCode: string;
  category: string;
  isPastEvent: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700">
        {eventCode}
      </span>
      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
        {category}
      </span>
      {isPastEvent && (
        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
          Past Event
        </span>
      )}
    </div>
  );
}

function AdminEventActionButtons({
  eventName,
  isDeleting,
  onEdit,
  onDelete,
}: {
  eventName: string;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onEdit}
        aria-label={`Edit ${eventName}`}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        Edit
      </button>
      <button
        type="button"
        disabled={isDeleting}
        onClick={onDelete}
        aria-label={`Delete ${eventName}`}
        className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isDeleting ? 'Deleting...' : 'Delete'}
      </button>
    </div>
  );
}

interface AdminEventHeaderProps {
  event: EventItem;
  isPastEvent: boolean;
  isDeleting: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function AdminEventHeader({ event, isPastEvent, isDeleting, onEdit, onDelete }: AdminEventHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <AdminEventBadges eventCode={event.eventCode} category={event.category} isPastEvent={isPastEvent} />
        <h3 className="mt-2 text-base font-bold text-slate-900">{event.name}</h3>
        <p className="mt-0.5 text-sm text-slate-600">
          {event.venue} · {formatEventDate(event.startsAt)}
        </p>
        <p className="mt-1 text-sm font-medium text-slate-800">
          {formatCurrency(event.ticketPrice)} ·{' '}
          <span className="text-emerald-700">{event.availableSeats} available seats</span>
        </p>
      </div>
      <AdminEventActionButtons eventName={event.name} isDeleting={isDeleting} onEdit={onEdit} onDelete={onDelete} />
    </div>
  );
}

interface AddSeatsInlineFormProps {
  eventId: string;
  eventName: string;
  seatsInput: string;
  isAddingSeats: boolean;
  onSeatsChange: (value: string) => void;
  onSubmit: (formEvent: FormEvent<HTMLFormElement>) => void;
}

function AddSeatsInlineForm({
  eventId, eventName, seatsInput, isAddingSeats, onSeatsChange, onSubmit,
}: AddSeatsInlineFormProps) {
  const seatsInputId = `add-seats-${eventId}`;
  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
      <div>
        <label htmlFor={seatsInputId} className="block text-xs font-semibold text-slate-700">
          Add Seats
        </label>
        <input
          id={seatsInputId} type="number" min={1} step={1} value={seatsInput}
          onChange={(e) => onSeatsChange(e.target.value)} aria-label={`Seats to add for ${eventName}`}
          className="mt-1 w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
      </div>
      <button
        type="submit" disabled={isAddingSeats} aria-label={`Add seats to ${eventName}`}
        className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isAddingSeats ? 'Adding...' : 'Add Seats'}
      </button>
    </form>
  );
}

function useAdminRowActions(
  event: EventItem,
  onDelete: (eventId: string) => Promise<void>,
  onAddSeats: (eventId: string, seats: number) => Promise<void>,
) {
  const [seatsInput, setSeatsInput] = useState('10');
  const [isAddingSeats, setIsAddingSeats] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  async function submitSeats(formEvent: FormEvent<HTMLFormElement>) {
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
      setRowError(error instanceof ApiError ? error.message : 'Unable to add seats. Please try again.');
    } finally {
      setIsAddingSeats(false);
    }
  }

  function requestDelete() {
    setRowError(null);
    setIsConfirmingDelete(true);
  }

  async function confirmDelete() {
    setRowError(null);
    setIsConfirmingDelete(false);
    try {
      await onDelete(event.id);
    } catch (error) {
      setRowError(error instanceof ApiError ? error.message : 'Unable to delete event. Please try again.');
    }
  }

  return {
    seatsInput, setSeatsInput, isAddingSeats, isConfirmingDelete,
    setIsConfirmingDelete, rowError, submitSeats, requestDelete, confirmDelete,
  };
}

export function AdminEventRow({
  event,
  isDeleting,
  onEdit,
  onDelete,
  onAddSeats,
}: AdminEventRowProps) {
  const actions = useAdminRowActions(event, onDelete, onAddSeats);

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <AdminEventHeader
        event={event} isPastEvent={new Date(event.startsAt).getTime() <= Date.now()}
        isDeleting={isDeleting} onEdit={() => onEdit(event)} onDelete={actions.requestDelete}
      />
      <AddSeatsInlineForm
        eventId={event.id} eventName={event.name} seatsInput={actions.seatsInput}
        isAddingSeats={actions.isAddingSeats} onSeatsChange={actions.setSeatsInput} onSubmit={actions.submitSeats}
      />
      {actions.rowError && (
        <p role="alert" className="mt-3 text-xs font-medium text-rose-700">{actions.rowError}</p>
      )}
      <ConfirmDialog
        isOpen={actions.isConfirmingDelete} title="Delete Event?"
        description={`Delete "${event.name}" (${event.eventCode})? This action cannot be undone.`}
        isConfirming={isDeleting} onCancel={() => actions.setIsConfirmingDelete(false)}
        onConfirm={() => void actions.confirmDelete()}
      />
    </article>
  );
}
