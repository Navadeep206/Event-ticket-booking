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

type FieldUpdater = <K extends keyof AdminEventFormState>(
  field: K,
  value: AdminEventFormState[K],
) => void;

function AdminEventFormHeader({
  editingCode,
  onCancelEdit,
}: {
  editingCode: string | null;
  onCancelEdit: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold text-slate-900">
        {editingCode ? `Edit Event (${editingCode})` : 'Create New Event'}
      </h2>
      {editingCode && (
        <button
          type="button"
          onClick={onCancelEdit}
          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel Edit
        </button>
      )}
    </div>
  );
}

function AdminEventIdentityFields({
  form,
  onFieldChange,
}: {
  form: AdminEventFormState;
  onFieldChange: FieldUpdater;
}) {
  const fields: Array<{ id: string; key: keyof AdminEventFormState; label: string; placeholder: string }> = [
    { id: 'admin-event-code', key: 'eventCode', label: 'Event Code', placeholder: 'Enter event code' },
    { id: 'admin-event-name', key: 'name', label: 'Event Name', placeholder: 'Enter event name' },
    { id: 'admin-event-venue', key: 'venue', label: 'Venue', placeholder: 'Enter venue' },
  ];
  return (
    <>
      {fields.map((f) => (
        <FormField
          key={f.id}
          id={f.id}
          name={f.key}
          label={f.label}
          type="text"
          value={form[f.key]}
          onChange={(e) => onFieldChange(f.key, e.target.value)}
          placeholder={f.placeholder}
        />
      ))}
    </>
  );
}

function AdminEventCategoryAndDate({
  form,
  onFieldChange,
}: {
  form: AdminEventFormState;
  onFieldChange: FieldUpdater;
}) {
  return (
    <>
      <div>
        <FormField
          id="admin-event-category"
          name="category"
          label="Category"
          type="text"
          list="admin-event-categories"
          value={form.category}
          onChange={(e) => onFieldChange('category', e.target.value)}
          placeholder="Select or type category"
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
        onChange={(e) => onFieldChange('startsAt', e.target.value)}
      />
    </>
  );
}

function AdminEventPricingFields({
  form,
  onFieldChange,
}: {
  form: AdminEventFormState;
  onFieldChange: FieldUpdater;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <FormField
        id="admin-event-price"
        name="ticketPrice"
        label="Ticket Price ($)"
        type="number"
        min="0"
        step="0.01"
        value={form.ticketPrice}
        onChange={(e) => onFieldChange('ticketPrice', e.target.value)}
        placeholder="0.00"
      />
      <FormField
        id="admin-event-seats"
        name="availableSeats"
        label="Available Seats"
        type="number"
        min="0"
        step="1"
        value={form.availableSeats}
        onChange={(e) => onFieldChange('availableSeats', e.target.value)}
        placeholder="Enter seats"
      />
    </div>
  );
}

function useAdminEventFormState(
  editingEvent: EventItem | null,
  onSubmit: (payload: CreateEventPayload) => Promise<void>,
) {
  const isEditing = editingEvent !== null;
  const [form, setForm] = useState<AdminEventFormState>(() =>
    editingEvent ? eventToFormState(editingEvent) : EMPTY_ADMIN_EVENT_FORM,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    const validation = validateAdminEventForm(form, isEditing);
    if (!validation.ok) {
      setErrorMessage(validation.error);
      return;
    }
    setIsSubmitting(true);
    try {
      await onSubmit(validation.payload);
      if (!isEditing) setForm(EMPTY_ADMIN_EVENT_FORM);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : 'Unable to save event. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return {
    form,
    setField: ((field, value) => setForm((prev) => ({ ...prev, [field]: value }))) as FieldUpdater,
    errorMessage,
    isSubmitting,
    submitLabel: isSubmitting
      ? isEditing
        ? 'Saving Changes...'
        : 'Creating Event...'
      : isEditing
        ? 'Save Changes'
        : 'Create Event',
    handleSubmit,
  };
}

export function AdminEventForm({ editingEvent, onSubmit, onCancelEdit }: AdminEventFormProps) {
  const state = useAdminEventFormState(editingEvent, onSubmit);

  return (
    <form
      onSubmit={state.handleSubmit}
      noValidate
      className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <AdminEventFormHeader
        editingCode={editingEvent?.eventCode ?? null}
        onCancelEdit={onCancelEdit}
      />
      {state.errorMessage && <ErrorBanner message={state.errorMessage} className="mt-4" />}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <AdminEventIdentityFields form={state.form} onFieldChange={state.setField} />
        <AdminEventCategoryAndDate form={state.form} onFieldChange={state.setField} />
        <AdminEventPricingFields form={state.form} onFieldChange={state.setField} />
      </div>
      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={state.isSubmitting}
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {state.submitLabel}
        </button>
      </div>
    </form>
  );
}
