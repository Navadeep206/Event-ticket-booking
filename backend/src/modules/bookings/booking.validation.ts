import {
  ConflictError,
  ForbiddenError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import type { BookingStatus } from './booking.types.js';

export function validatePositiveWholeNumber(value: number, fieldLabel: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(`${fieldLabel} must be a whole number of at least 1`);
  }
  return value;
}

export function validateNonEmptyId(value: string, fieldLabel: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new ValidationError(`${fieldLabel} is required`);
  }
  return trimmed;
}

/**
 * Computes total ticket price rounded to 2 decimal places (cents) to avoid
 * IEEE-754 floating-point drift.
 */
export function calculateTotalPrice(unitPrice: number, ticketsCount: number): number {
  return Math.round(unitPrice * ticketsCount * 100) / 100;
}

export function assertEventOpenForBooking(
  startsAt: Date,
  availableSeats: number,
  ticketsCount: number,
  now: Date,
): void {
  if (startsAt.getTime() <= now.getTime()) {
    throw new ValidationError('Cannot book tickets for an event that has already started');
  }
  if (ticketsCount > availableSeats) {
    throw new ValidationError('Not enough available seats');
  }
}

export function assertBookingCancellable(params: {
  bookingUserId: string;
  requesterUserId: string;
  status: BookingStatus;
  eventStartsAt: Date;
  now: Date;
}): void {
  if (params.bookingUserId !== params.requesterUserId) {
    throw new ForbiddenError('You can only cancel your own bookings');
  }
  if (params.status === 'CANCELLED') {
    throw new ConflictError('Booking is already cancelled');
  }
  if (params.eventStartsAt.getTime() <= params.now.getTime()) {
    throw new ValidationError('Cannot cancel booking after the event has started');
  }
}
