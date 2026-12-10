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
    ticketPrice: validateNonNegativePrice(input.ticketPrice),
    availableSeats: validateNonNegativeSeats(input.availableSeats),
  };
}

export function validateUpdateEventInput(input: UpdateEventInput): UpdateEventData {
  const data: UpdateEventData = {};

  if (input.eventCode !== undefined) {
    data.eventCode = normalizeEventCode(input.eventCode);
  }
  if (input.name !== undefined) {
    data.name = normalizeRequiredText(input.name, 'Event name');
  }
  if (input.venue !== undefined) {
    data.venue = normalizeRequiredText(input.venue, 'Venue');
  }
  if (input.category !== undefined) {
    data.category = normalizeRequiredText(input.category, 'Category');
  }
  if (input.startsAt !== undefined) {
    data.startsAt = parseValidDate(input.startsAt, 'Event start date');
  }
  if (input.ticketPrice !== undefined) {
    data.ticketPrice = validateNonNegativePrice(input.ticketPrice);
  }
  if (input.availableSeats !== undefined) {
    data.availableSeats = validateNonNegativeSeats(input.availableSeats);
  }

  if (Object.keys(data).length === 0) {
    throw new ValidationError('At least one field must be provided to update');
  }

  return data;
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
  if (filter.from !== undefined) {
    normalized.from = parseValidDate(filter.from, 'Filter start date');
  }
  if (filter.to !== undefined) {
    normalized.to = parseValidDate(filter.to, 'Filter end date');
  }
  if (normalized.from && normalized.to && normalized.from.getTime() > normalized.to.getTime()) {
    throw new ValidationError('Filter start date must not be after end date');
  }
  if (filter.minPrice !== undefined) {
    normalized.minPrice = validateNonNegativePrice(filter.minPrice, 'Minimum price');
  }
  if (filter.maxPrice !== undefined) {
    normalized.maxPrice = validateNonNegativePrice(filter.maxPrice, 'Maximum price');
  }
  if (
    normalized.minPrice !== undefined &&
    normalized.maxPrice !== undefined &&
    normalized.minPrice > normalized.maxPrice
  ) {
    throw new ValidationError('Minimum price must not exceed maximum price');
  }

  return normalized;
}

