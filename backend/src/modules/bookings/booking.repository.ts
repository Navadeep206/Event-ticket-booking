import { toDecimalNumber, type DecimalLike } from '../../config/prisma.utils.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  ConflictError,
  mapPrismaErrorToAppError,
  NotFoundError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import type { EventRecord } from '../events/event.types.js';
import type {
  BookingEventSummary,
  BookingRecord,
  BookingRepository,
  BookingStatus,
  BookTicketsAtomicParams,
  CancelBookingAtomicParams,
} from './booking.types.js';
import {
  assertBookingCancellable,
  assertEventOpenForBooking,
  calculateTotalPrice,
} from './booking.validation.js';

type PrismaEventRow = {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: DecimalLike;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
};

type PrismaBookingRow = {
  id: string;
  userId: string;
  eventId: string;
  ticketsCount: number;
  totalPrice: DecimalLike;
  bookedAt: Date;
  status: BookingStatus;
  event?: PrismaEventRow;
};

function mapEventRow(row: PrismaEventRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.eventCode,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.startsAt,
    ticketPrice: toDecimalNumber(row.ticketPrice),
    availableSeats: row.availableSeats,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapEventSummary(row: PrismaEventRow): BookingEventSummary {
  return {
    id: row.id,
    eventCode: row.eventCode,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.startsAt,
    ticketPrice: toDecimalNumber(row.ticketPrice),
  };
}

function mapBookingRow(row: PrismaBookingRow): BookingRecord {
  return {
    id: row.id,
    userId: row.userId,
    eventId: row.eventId,
    ticketsCount: row.ticketsCount,
    totalPrice: toDecimalNumber(row.totalPrice),
    bookedAt: row.bookedAt,
    status: row.status,
    ...(row.event ? { event: mapEventSummary(row.event) } : {}),
  };
}

/**
 * Prisma-backed `BookingRepository` using `$transaction` and conditional updates
 * to enforce seat consistency and prevent double-cancellations under concurrency.
 */
export class PrismaBookingRepository implements BookingRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async bookTicketsAtomic({
    userId,
    eventId,
    ticketsCount,
    now,
  }: BookTicketsAtomicParams): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new NotFoundError('Event not found');
      }

      assertEventOpenForBooking(event.startsAt, event.availableSeats, ticketsCount, now);

      const decrementResult = await tx.event.updateMany({
        where: {
          id: eventId,
          availableSeats: { gte: ticketsCount },
          startsAt: { gt: now },
        },
        data: {
          availableSeats: { decrement: ticketsCount },
        },
      });

      if (decrementResult.count === 0) {
        throw new ValidationError('Not enough available seats');
      }

      const totalPrice = calculateTotalPrice(toDecimalNumber(event.ticketPrice), ticketsCount);

      try {
        const created = await tx.booking.create({
          data: {
            userId,
            eventId,
            ticketsCount,
            totalPrice,
            bookedAt: now,
            status: 'CONFIRMED',
          },
          include: {
            event: true,
          },
        });

        return mapBookingRow(created);
      } catch (error) {
        throw mapPrismaErrorToAppError(error);
      }
    });
  }

  async addSeats(eventId: string, seats: number): Promise<EventRecord> {
    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({ where: { id: eventId } });
      if (!event) {
        throw new NotFoundError('Event not found');
      }

      try {
        const updated = await tx.event.update({
          where: { id: eventId },
          data: {
            availableSeats: { increment: seats },
          },
        });

        return mapEventRow(updated);
      } catch (error) {
        throw mapPrismaErrorToAppError(error);
      }
    });
  }

  async listByUserId(userId: string): Promise<BookingRecord[]> {
    const rows = await this.prisma.booking.findMany({
      where: { userId },
      include: { event: true },
      orderBy: [{ bookedAt: 'desc' }, { id: 'desc' }],
    });

    return rows.map(mapBookingRow);
  }

  async cancelBookingAtomic({
    bookingId,
    requesterUserId,
    now,
  }: CancelBookingAtomicParams): Promise<BookingRecord> {
    return this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { event: true },
      });

      if (!booking) {
        throw new NotFoundError('Booking not found');
      }

      assertBookingCancellable({
        bookingUserId: booking.userId,
        requesterUserId,
        status: booking.status,
        eventStartsAt: booking.event.startsAt,
        now,
      });

      const cancelResult = await tx.booking.updateMany({
        where: {
          id: bookingId,
          status: 'CONFIRMED',
        },
        data: {
          status: 'CANCELLED',
        },
      });

      if (cancelResult.count === 0) {
        throw new ConflictError('Booking is already cancelled');
      }

      await tx.event.update({
        where: { id: booking.eventId },
        data: {
          availableSeats: { increment: booking.ticketsCount },
        },
      });

      return mapBookingRow({
        ...booking,
        status: 'CANCELLED',
      });
    });
  }
}
