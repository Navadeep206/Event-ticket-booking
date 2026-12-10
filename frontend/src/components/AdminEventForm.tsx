import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import type { CreateEventPayload, EventItem } from '../types/event.types';
import {
  EMPTY_ADMIN_EVENT_FORM,
  eventToFormState,
  validateAdminEventForm,
  type AdminEventFormState,
} from '../utils/adminEventForm';
import { ErrorBanner } from './FeedbackStates';
import { FormField } from './FormField';

const SUGGESTED_CATEGORIES = ['Concert', 'Conference', 'Sports', 'Theatre', 'Comedy', 'Workshop'];

interface AdminEventFormProps {
  editingEvent: EventItem | null;
  onSubmit: (payload: CreateEventPayload) => Promise<void>;
  onCancelEdit: () => void;
}

export function AdminEventForm({
  editingEvent,
  onSubmit,
  onCancelEdit,
}: AdminEventFormProps) {
  const isEditing = editingEvent !== null;
  const [form, setForm] = useState<AdminEventFormState>(() =>
    editingEvent ? eventToFormState(editingEvent) : EMPTY_ADMIN_EVENT_FORM,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField<K extends keyof AdminEventFormState>(
    field: K,
    value: AdminEventFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const validation = validateAdminEventForm(form);
    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(validation.payload);
      if (!isEditing) {
        setForm(EMPTY_ADMIN_EVENT_FORM);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Unable to save event. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const submitLabel = isSubmitting
    ? isEditing
      ? 'Saving Changes...'
      : 'Creating Event...'
    : isEditing
      ? 'Save Changes'
      : 'Create Event';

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

      {errorMessage && <ErrorBanner message={errorMessage} className="mt-4" />}

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <FormField
          id="admin-event-code"
          name="eventCode"
          label="Event Code"
          type="text"
          value={form.eventCode}
          onChange={(e) => updateField('eventCode', e.target.value)}
          placeholder="EVT-2026"
        />
        <FormField
          id="admin-event-name"
          name="name"
          label="Event Name"
          type="text"
          value={form.name}
          onChange={(e) => updateField('name', e.target.value)}
          placeholder="Summer Jazz Festival"
        />
        <FormField
          id="admin-event-venue"
          name="venue"
          label="Venue"
          type="text"
          value={form.venue}
          onChange={(e) => updateField('venue', e.target.value)}
          placeholder="Grand Arena"
        />

        <div>
          <FormField
            id="admin-event-category"
            name="category"
            label="Category"
            type="text"
            list="admin-event-categories"
            value={form.category}
            onChange={(e) => updateField('category', e.target.value)}
            placeholder="Concert"
          />
          <datalist id="admin-event-categories">
            {SUGGESTED_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </div>

        <FormField
          id="admin-event-starts-at"
          name="startsAt"
          label="Start Date & Time"
          type="datetime-local"
          value={form.startsAt}
          onChange={(e) => updateField('startsAt', e.target.value)}
        />

        <div className="grid grid-cols-2 gap-3">
          <FormField
            id="admin-event-price"
            name="ticketPrice"
            label="Ticket Price ($)"
            type="number"
            min="0"
            step="0.01"
            value={form.ticketPrice}
            onChange={(e) => updateField('ticketPrice', e.target.value)}
            placeholder="49.99"
          />
          <FormField
            id="admin-event-seats"
            name="availableSeats"
            label="Available Seats"
            type="number"
            min="0"
            step="1"
            value={form.availableSeats}
            onChange={(e) => updateField('availableSeats', e.target.value)}
            placeholder="100"
          />
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
