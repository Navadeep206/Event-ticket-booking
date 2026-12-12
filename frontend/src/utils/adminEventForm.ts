import type { CreateEventPayload, EventItem } from '../types/event.types';

export interface AdminEventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: string;
  availableSeats: string;
}

export const EMPTY_ADMIN_EVENT_FORM: AdminEventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: '',
  startsAt: '',
  ticketPrice: '',
  availableSeats: '',
};

export function toDateTimeLocalValue(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function eventToFormState(event: EventItem): AdminEventFormState {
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

export type AdminFormValidationResult =
  | { ok: true; payload: CreateEventPayload }
  | { ok: false; error: string };

function validateNumericFields(
  form: AdminEventFormState,
  isEditing: boolean,
): { ok: true; ticketPrice: number; availableSeats: number } | { ok: false; error: string } {
  const ticketPrice = Number(form.ticketPrice);
  if (form.ticketPrice.trim() === '' || !Number.isFinite(ticketPrice) || ticketPrice <= 0) {
    return { ok: false, error: 'Ticket price must be greater than 0.' };
  }

  const availableSeats = Number(form.availableSeats);
  const minSeats = isEditing ? 0 : 1;
  if (
    form.availableSeats.trim() === '' ||
    !Number.isInteger(availableSeats) ||
    availableSeats < minSeats
  ) {
    return {
      ok: false,
      error: isEditing
        ? 'Available seats must be a non-negative whole number.'
        : 'Available seats must be a whole number of at least 1.',
    };
  }

  return { ok: true, ticketPrice, availableSeats };
}

export function validateAdminEventForm(
  form: AdminEventFormState,
  isEditing = false,
): AdminFormValidationResult {
  const requiredFields: Array<[string, string]> = [
    [form.eventCode.trim(), 'Event code is required.'],
    [form.name.trim(), 'Event name is required.'],
    [form.venue.trim(), 'Venue is required.'],
    [form.category.trim(), 'Category is required.'],
  ];

  for (const [value, error] of requiredFields) {
    if (!value) {
      return { ok: false, error };
    }
  }

  const parsedDate = new Date(form.startsAt);
  if (!form.startsAt || Number.isNaN(parsedDate.getTime())) {
    return { ok: false, error: 'A valid start date and time is required.' };
  }

  const numbers = validateNumericFields(form, isEditing);
  if (!numbers.ok) {
    return numbers;
  }

  return {
    ok: true,
    payload: {
      eventCode: form.eventCode.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category.trim(),
      startsAt: parsedDate.toISOString(),
      ticketPrice: numbers.ticketPrice,
      availableSeats: numbers.availableSeats,
    },
  };
}

