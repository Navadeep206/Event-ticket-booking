import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { CreateEventPayload, EventItem } from '../types/event.types';

const SUGGESTED_CATEGORIES = ['Concert', 'Conference', 'Sports', 'Theatre', 'Comedy', 'Workshop'];

interface AdminEventFormProps {
  editingEvent: EventItem | null;
  onSubmit: (payload: CreateEventPayload) => Promise<void>;
  onCancelEdit: () => void;
}

interface FormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: string;
  availableSeats: string;
}

const EMPTY_FORM: FormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  ticketPrice: '',
  availableSeats: '',
};

function toDateTimeLocalValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function eventToFormState(event: EventItem): FormState {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    startsAt: toDateTimeLocalValue(event.startsAt),
    ticketPrice: String(event.ticketPrice),
    availableSeats: String(event.availableSeats),
  };
}

export function AdminEventForm({
  editingEvent,
  onSubmit,
  onCancelEdit,
}: AdminEventFormProps) {
  const isEditing = editingEvent !== null;
  const [form, setForm] = useState<FormState>(() =>
    editingEvent ? eventToFormState(editingEvent) : EMPTY_FORM,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setForm(editingEvent ? eventToFormState(editingEvent) : EMPTY_FORM);
    setErrorMessage(null);
  }, [editingEvent]);

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const eventCode = form.eventCode.trim();
    const name = form.name.trim();
    const venue = form.venue.trim();
    const category = form.category.trim();
    const parsedDate = new Date(form.startsAt);
    const ticketPrice = Number(form.ticketPrice);
    const availableSeats = Number(form.availableSeats);

    if (!eventCode) {
      setErrorMessage('Event code is required.');
      return;
    }
    if (!name) {
      setErrorMessage('Event name is required.');
      return;
    }
    if (!venue) {
      setErrorMessage('Venue is required.');
      return;
    }
    if (!category) {
      setErrorMessage('Category is required.');
      return;
    }
    if (!form.startsAt || Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('A valid start date and time is required.');
      return;
    }
    if (form.ticketPrice.trim() === '' || !Number.isFinite(ticketPrice) || ticketPrice < 0) {
      setErrorMessage('Ticket price must be a non-negative number.');
      return;
    }
    if (
      form.availableSeats.trim() === '' ||
      !Number.isInteger(availableSeats) ||
      availableSeats < 0
    ) {
      setErrorMessage('Available seats must be a non-negative whole number.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        eventCode,
        name,
        venue,
        category,
        startsAt: parsedDate.toISOString(),
        ticketPrice,
        availableSeats,
      });

      if (!isEditing) {
        setForm(EMPTY_FORM);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : 'Unable to save event. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">
          {isEditing ? `Edit Event (${editingEvent.eventCode})` : 'Create New Event'}
        </h2>
        {isEditing && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {errorMessage}
        </div>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label
            htmlFor="admin-event-code"
            className="block text-xs font-semibold text-slate-700"
          >
            Event Code
          </label>
          <input
            id="admin-event-code"
            name="eventCode"
            type="text"
            value={form.eventCode}
            onChange={(e) => updateField('eventCode', e.target.value)}
            placeholder="EVT-2026"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="admin-event-name"
            className="block text-xs font-semibold text-slate-700"
          >
            Event Name
          </label>
          <input
            id="admin-event-name"
            name="name"
            type="text"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="Summer Jazz Festival"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="admin-event-venue"
            className="block text-xs font-semibold text-slate-700"
          >
            Venue
          </label>
          <input
            id="admin-event-venue"
            name="venue"
            type="text"
            value={form.venue}
            onChange={(e) => updateField('venue', e.target.value)}
            placeholder="Grand Arena"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="admin-event-category"
            className="block text-xs font-semibold text-slate-700"
          >
            Category
          </label>
          <input
            id="admin-event-category"
            name="category"
            type="text"
            list="admin-event-categories"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            placeholder="Concert"
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <datalist id="admin-event-categories">
            {SUGGESTED_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </div>

        <div>
          <label
            htmlFor="admin-event-starts-at"
            className="block text-xs font-semibold text-slate-700"
          >
            Start Date &amp; Time
          </label>
          <input
            id="admin-event-starts-at"
            name="startsAt"
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => updateField('startsAt', e.target.value)}
            className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="admin-event-price"
              className="block text-xs font-semibold text-slate-700"
            >
              Ticket Price ($)
            </label>
            <input
              id="admin-event-price"
              name="ticketPrice"
              type="number"
              min="0"
              step="0.01"
              value={form.ticketPrice}
              onChange={(e) => updateField('ticketPrice', e.target.value)}
              placeholder="49.99"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="admin-event-seats"
              className="block text-xs font-semibold text-slate-700"
            >
              Available Seats
            </label>
            <input
              id="admin-event-seats"
              name="availableSeats"
              type="number"
              min="0"
              step="1"
              value={form.availableSeats}
              onChange={(e) => updateField('availableSeats', e.target.value)}
              placeholder="100"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting
            ? isEditing
              ? 'Saving Changes...'
              : 'Creating Event...'
            : isEditing
              ? 'Save Changes'
              : 'Create Event'}
        </button>
      </div>
    </form>
  );
}

