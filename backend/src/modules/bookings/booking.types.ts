import type { BookingStatus as PrismaBookingStatus } from '../../generated/prisma/client.js';
import type { EventRecord } from '../events/event.types.js';

export type BookingStatus = PrismaBookingStatus;

export interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  ticketsCount: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  event?: BookingEventSummary;
}

export interface CreateBookingInput {
  userId: string;
  eventId: string;
  ticketsCount: number;
}

export interface AddSeatsInput {
  eventId: string;
  seats: number;
}

export interface CancelBookingInput {
  bookingId: string;
  requesterUserId: string;
}

export interface BookTicketsAtomicParams {
  userId: string;
  eventId: string;
  ticketsCount: number;
  now: Date;
}

export interface CancelBookingAtomicParams {
  bookingId: string;
  requesterUserId: string;
  now: Date;
}

export interface BookingRepository {
  bookTicketsAtomic(params: BookTicketsAtomicParams): Promise<BookingRecord>;
  addSeats(eventId: string, seats: number): Promise<EventRecord>;
  listByUserId(userId: string): Promise<BookingRecord[]>;
  cancelBookingAtomic(params: CancelBookingAtomicParams): Promise<BookingRecord>;
}

