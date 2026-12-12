import { ValidationError } from '../../middleware/error.middleware.js';
import type {
  CreateEventData,
  CreateEventInput,
  EventSearchFilter,
  NormalizedEventFilter,
  UpdateEventData,
  UpdateEventInput,
} from './event.types.js';

export function normalizeEventCode(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (normalized.length === 0) {
    throw new ValidationError('Event code is required');
  }
  return normalized;
}

export function normalizeRequiredText(value: string, fieldLabel: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${fieldLabel} is required`);
  }
  return trimmed;
}

export function parseValidDate(value: Date | string, fieldLabel: string): Date {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`${fieldLabel} must be a valid date`);
  }
  return date;
}

function parseSearchEndDate(value: Date | string): Date {
  const date = parseValidDate(value, 'Filter end date');
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
}

export function validatePositivePrice(value: number, fieldLabel = 'Ticket price'): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new ValidationError(`${fieldLabel} must be greater than 0`);
  }
  return value;
}

export function validatePositiveSeats(value: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ValidationError('Available seats must be a whole number of at least 1');
  }
  return value;
}

export function validateNonNegativePrice(value: number, fieldLabel = 'Ticket price'): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new ValidationError(`${fieldLabel} must be a non-negative number`);
  }
  return value;
}

export function validateNonNegativeSeats(value: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new ValidationError('Available seats must be a non-negative integer');
  }
  return value;
}

export function validateCreateEventInput(input: CreateEventInput): CreateEventData {
  return {
    eventCode: normalizeEventCode(input.eventCode),
    name: normalizeRequiredText(input.name, 'Event name'),
    venue: normalizeRequiredText(input.venue, 'Venue'),
    category: normalizeRequiredText(input.category, 'Category'),
    startsAt: parseValidDate(input.startsAt, 'Event start date'),
    ticketPrice: validatePositivePrice(input.ticketPrice),
    availableSeats: validatePositiveSeats(input.availableSeats),
  };
}

function mapDefinedField<K extends keyof UpdateEventData>(
  target: UpdateEventData,
  key: K,
  value: UpdateEventInput[K],
  transform: (val: NonNullable<UpdateEventInput[K]>) => UpdateEventData[K],
): void {
  if (value !== undefined) {
    target[key] = transform(value as NonNullable<UpdateEventInput[K]>);
  }
}

export function validateUpdateEventInput(input: UpdateEventInput): UpdateEventData {
  const data: UpdateEventData = {};

  mapDefinedField(data, 'eventCode', input.eventCode, normalizeEventCode);
  mapDefinedField(data, 'name', input.name, (v) => normalizeRequiredText(v, 'Event name'));
  mapDefinedField(data, 'venue', input.venue, (v) => normalizeRequiredText(v, 'Venue'));
  mapDefinedField(data, 'category', input.category, (v) =>
    normalizeRequiredText(v, 'Category'),
  );
  mapDefinedField(data, 'startsAt', input.startsAt, (v) =>
    parseValidDate(v, 'Event start date'),
  );
  mapDefinedField(data, 'ticketPrice', input.ticketPrice, (v) =>
    validatePositivePrice(v),
  );
  mapDefinedField(data, 'availableSeats', input.availableSeats, validateNonNegativeSeats);

  if (Object.keys(data).length === 0) {
    throw new ValidationError('At least one field must be provided to update');
  }

  return data;
}

function assignDateRange(
  target: NormalizedEventFilter,
  filter: EventSearchFilter,
): void {
  if (filter.from !== undefined) {
    target.from = parseValidDate(filter.from, 'Filter start date');
  }
  if (filter.to !== undefined) {
    target.to = parseSearchEndDate(filter.to);
  }
  if (target.from && target.to && target.from.getTime() > target.to.getTime()) {
    throw new ValidationError('Filter start date must not be after end date');
  }
}

function assignPriceRange(
  target: NormalizedEventFilter,
  filter: EventSearchFilter,
): void {
  if (filter.minPrice !== undefined) {
    target.minPrice = validateNonNegativePrice(filter.minPrice, 'Minimum price');
  }
  if (filter.maxPrice !== undefined) {
    target.maxPrice = validateNonNegativePrice(filter.maxPrice, 'Maximum price');
  }
  if (
    target.minPrice !== undefined &&
    target.maxPrice !== undefined &&
    target.minPrice > target.maxPrice
  ) {
    throw new ValidationError('Minimum price must not exceed maximum price');
  }
}

export function normalizeEventSearchFilter(filter: EventSearchFilter): NormalizedEventFilter {
  const normalized: NormalizedEventFilter = {};

  if (filter.name?.trim()) {
    normalized.name = filter.name.trim();
  }
  if (filter.venue?.trim()) {
    normalized.venue = filter.venue.trim();
  }
  if (filter.category?.trim()) {
    normalized.category = filter.category.trim();
  }

  assignDateRange(normalized, filter);
  assignPriceRange(normalized, filter);

  return normalized;
}
