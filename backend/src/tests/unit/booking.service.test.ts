import { describe, expect, it, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import { PrismaBookingRepository } from '../../modules/bookings/booking.repository.js';
import { BookingService } from '../../modules/bookings/booking.service.js';
import type {
  BookingRecord,
  BookingRepository,
} from '../../modules/bookings/booking.types.js';
import type { EventRecord } from '../../modules/events/event.types.js';

function createInMemoryBookingRepository(
  seedEvents: EventRecord[] = [],
  seedBookings: BookingRecord[] = [],
): {
  repository: BookingRepository;
  events: Map<string, EventRecord>;
  bookings: Map<string, BookingRecord>;
} {
  const events = new Map<string, EventRecord>(seedEvents.map((e) => [e.id, { ...e }]));
  const bookings = new Map<string, BookingRecord>(seedBookings.map((b) => [b.id, { ...b }]));
  let sequence = seedBookings.length + 1;

  const repository: BookingRepository = {
    async bookTicketsAtomic({ userId, eventId, ticketsCount, now }): Promise<BookingRecord> {
      const event = events.get(eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }
      if (event.startsAt.getTime() <= now.getTime()) {
        throw new ValidationError('Cannot book tickets for an event that has already started');
      }
      if (ticketsCount > event.availableSeats) {
        throw new ValidationError('Not enough available seats');
      }

      event.availableSeats -= ticketsCount;
      event.updatedAt = new Date(now.getTime());

      const totalPrice = Math.round(event.ticketPrice * ticketsCount * 100) / 100;
      const created: BookingRecord = {
        id: `booking-${sequence++}`,
        userId,
        eventId,
        ticketsCount,
        totalPrice,
        bookedAt: new Date(now.getTime()),
        status: 'CONFIRMED',
        event: {
          id: event.id,
          eventCode: event.eventCode,
          name: event.name,
          venue: event.venue,
          category: event.category,
          startsAt: event.startsAt,
          ticketPrice: event.ticketPrice,
        },
      };
      bookings.set(created.id, created);
      return { ...created };
    },

    async addSeats(eventId: string, seats: number): Promise<EventRecord> {
      const event = events.get(eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }
      event.availableSeats += seats;
      return { ...event };
    },

    async listByUserId(userId: string): Promise<BookingRecord[]> {
      return [...bookings.values()]
        .filter((b) => b.userId === userId)
        .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime())
        .map((b) => ({ ...b }));
    },

    async cancelBookingAtomic({ bookingId, requesterUserId, now }): Promise<BookingRecord> {
      const booking = bookings.get(bookingId);
      if (!booking) {
        throw new NotFoundError('Booking not found');
      }
      if (booking.userId !== requesterUserId) {
        throw new ForbiddenError('You can only cancel your own bookings');
      }
      if (booking.status === 'CANCELLED') {
        throw new ConflictError('Booking is already cancelled');
      }
      const event = events.get(booking.eventId);
      if (!event) {
        throw new NotFoundError('Event not found');
      }
      if (event.startsAt.getTime() <= now.getTime()) {
        throw new ValidationError('Cannot cancel booking after the event has started');
      }

      booking.status = 'CANCELLED';
      event.availableSeats += booking.ticketsCount;
      return { ...booking };
    },
  };

  return { repository, events, bookings };
}

describe('BookingService (TDD unit tests)', () => {
  let currentNow = new Date('2026-12-15T10:00:00.000Z');

  function makeEvent(overrides: Partial<EventRecord> = {}): EventRecord {
    return {
      id: 'event-1',
      eventCode: 'EVT-101',
      name: 'Winter Rock Fest',
      venue: 'Grand Arena',
      category: 'Concert',
      startsAt: new Date('2026-12-20T19:00:00.000Z'),
      ticketPrice: 19.99,
      availableSeats: 10,
      createdAt: new Date('2026-12-10T10:00:00.000Z'),
      updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      ...overrides,
    };
  }

  function createSubject(seedEvents: EventRecord[] = [makeEvent()]) {
    currentNow = new Date('2026-12-15T10:00:00.000Z');
    const store = createInMemoryBookingRepository(seedEvents);
    const service = new BookingService(store.repository, () => currentNow);
    return { ...store, service };
  }

  describe('createBooking', () => {
    it('books tickets, decrements availableSeats, snapshots totalPrice, and records CONFIRMED status', async () => {
      const { service, events } = createSubject();

      const booking = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 3,
      });

      expect(booking).toMatchObject({
        id: 'booking-1',
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 3,
        totalPrice: 59.97,
        bookedAt: new Date('2026-12-15T10:00:00.000Z'),
        status: 'CONFIRMED',
      });
      expect(events.get('event-1')?.availableSeats).toBe(7);

      // Simulate later event ticketPrice update — booking totalPrice snapshot remains 59.97
      events.get('event-1')!.ticketPrice = 99.99;
      const userBookings = await service.listUserBookings('user-1');
      expect(userBookings[0]?.totalPrice).toBe(59.97);
    });

    it('rejects invalid ticket counts (0, negative, decimal, NaN, or exceeding availableSeats) without changing seats', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 5 })]);

      for (const badCount of [0, -2, 1.5, Number.NaN, 6]) {
        await expect(
          service.createBooking({
            userId: 'user-1',
            eventId: 'event-1',
            ticketsCount: badCount,
          }),
        ).rejects.toBeInstanceOf(ValidationError);
      }

      expect(events.get('event-1')?.availableSeats).toBe(5);
    });

    it('rejects booking past or currently-starting events without changing availableSeats', async () => {
      const { service, events } = createSubject([
        makeEvent({
          id: 'past-event',
          startsAt: new Date('2026-12-14T10:00:00.000Z'),
          availableSeats: 8,
        }),
        makeEvent({
          id: 'starting-now-event',
          startsAt: new Date('2026-12-15T10:00:00.000Z'),
          availableSeats: 8,
        }),
      ]);

      await expect(
        service.createBooking({ userId: 'user-1', eventId: 'past-event', ticketsCount: 2 }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createBooking({
          userId: 'user-1',
          eventId: 'starting-now-event',
          ticketsCount: 2,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      expect(events.get('past-event')?.availableSeats).toBe(8);
      expect(events.get('starting-now-event')?.availableSeats).toBe(8);
    });

    it('rejects booking a non-existent event with NotFoundError', async () => {
      const { service } = createSubject();

      await expect(
        service.createBooking({ userId: 'user-1', eventId: 'missing-event', ticketsCount: 1 }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('addSeats', () => {
    it('adds whole positive seats to an existing event', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 10 })]);

      const updated = await service.addSeats({ eventId: 'event-1', seats: 15 });

      expect(updated.availableSeats).toBe(25);
      expect(events.get('event-1')?.availableSeats).toBe(25);
    });

    it('rejects non-positive or non-integer seat additions and missing events', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 10 })]);

      for (const badSeats of [0, -5, 2.5, Number.NaN]) {
        await expect(
          service.addSeats({ eventId: 'event-1', seats: badSeats }),
        ).rejects.toBeInstanceOf(ValidationError);
      }

      await expect(
        service.addSeats({ eventId: 'missing-event', seats: 5 }),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(events.get('event-1')?.availableSeats).toBe(10);
    });
  });

  describe('listUserBookings', () => {
    it('lists only bookings for the requested user ordered most recent first', async () => {
      const { service } = createSubject([
        makeEvent({ id: 'event-1', availableSeats: 20 }),
        makeEvent({ id: 'event-2', eventCode: 'EVT-102', availableSeats: 20 }),
      ]);

      currentNow = new Date('2026-12-15T10:00:00.000Z');
      const first = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 1,
      });

      await service.createBooking({
        userId: 'user-2',
        eventId: 'event-2',
        ticketsCount: 2,
      });

      currentNow = new Date('2026-12-15T12:00:00.000Z');
      const second = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-2',
        ticketsCount: 3,
      });

      const user1Bookings = await service.listUserBookings('user-1');
      expect(user1Bookings.map((b) => b.id)).toEqual([second.id, first.id]);
    });
  });

  describe('cancelBooking', () => {
    it('cancels a CONFIRMED booking before event start and restores seats', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 10 })]);

      const booking = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 4,
      });
      expect(events.get('event-1')?.availableSeats).toBe(6);

      const cancelled = await service.cancelBooking({
        bookingId: booking.id,
        requesterUserId: 'user-1',
      });

      expect(cancelled.status).toBe('CANCELLED');
      expect(events.get('event-1')?.availableSeats).toBe(10);
    });

    it('rejects cancelling a non-existent booking with NotFoundError', async () => {
      const { service } = createSubject();

      await expect(
        service.cancelBooking({ bookingId: 'missing-booking', requesterUserId: 'user-1' }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('rejects cancelling another user’s booking with ForbiddenError without restoring seats', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 10 })]);
      const booking = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 3,
      });

      await expect(
        service.cancelBooking({ bookingId: booking.id, requesterUserId: 'user-2' }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      expect(events.get('event-1')?.availableSeats).toBe(7);
    });

    it('rejects cancelling after the event has started or at start time without restoring seats', async () => {
      const { service, events } = createSubject([
        makeEvent({
          startsAt: new Date('2026-12-20T19:00:00.000Z'),
          availableSeats: 10,
        }),
      ]);

      const booking = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 2,
      });

      // Advance clock to exact event start time
      currentNow = new Date('2026-12-20T19:00:00.000Z');

      await expect(
        service.cancelBooking({ bookingId: booking.id, requesterUserId: 'user-1' }),
      ).rejects.toBeInstanceOf(ValidationError);

      expect(events.get('event-1')?.availableSeats).toBe(8);
    });

    it('prevents cancelling the same booking twice with ConflictError and does not double-restore seats', async () => {
      const { service, events } = createSubject([makeEvent({ availableSeats: 10 })]);

      const booking = await service.createBooking({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 4,
      });

      await service.cancelBooking({ bookingId: booking.id, requesterUserId: 'user-1' });
      expect(events.get('event-1')?.availableSeats).toBe(10);

      await expect(
        service.cancelBooking({ bookingId: booking.id, requesterUserId: 'user-1' }),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(events.get('event-1')?.availableSeats).toBe(10);
    });
  });

  describe('PrismaBookingRepository transactional mapping', () => {
    it('executes atomic booking inside prisma.$transaction and maps Decimal fields to numbers', async () => {
      const eventRow = {
        id: 'event-1',
        eventCode: 'EVT-101',
        name: 'Winter Rock Fest',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: { toNumber: () => 25.5 },
        availableSeats: 10,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      };

      const bookingRow = {
        id: 'booking-db-1',
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 2,
        totalPrice: { toNumber: () => 51 },
        bookedAt: currentNow,
        status: 'CONFIRMED' as const,
        event: eventRow,
      };

      const txMock = {
        event: {
          findUnique: vi.fn().mockResolvedValue(eventRow),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
        booking: {
          create: vi.fn().mockResolvedValue(bookingRow),
        },
      };

      const prismaMock = {
        $transaction: vi.fn(async (fn: (tx: typeof txMock) => Promise<unknown>) => fn(txMock)),
      } as unknown as PrismaClient;

      const repository = new PrismaBookingRepository(prismaMock);
      const created = await repository.bookTicketsAtomic({
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 2,
        now: currentNow,
      });

      expect(created.totalPrice).toBe(51);
      expect(created.event?.ticketPrice).toBe(25.5);
      expect(txMock.event.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'event-1',
          availableSeats: { gte: 2 },
          startsAt: { gt: currentNow },
        },
        data: {
          availableSeats: { decrement: 2 },
        },
      });
    });

    it('rejects blank identifiers in BookingService with ValidationError', async () => {
      const { service } = createSubject();

      await expect(
        service.createBooking({ userId: '   ', eventId: 'event-1', ticketsCount: 1 }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.addSeats({ eventId: '', seats: 5 }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(service.listUserBookings('   ')).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.cancelBooking({ bookingId: '', requesterUserId: 'user-1' }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('executes addSeats, listByUserId, and cancelBookingAtomic in PrismaBookingRepository', async () => {
      const eventRow = {
        id: 'event-1',
        eventCode: 'EVT-101',
        name: 'Winter Rock Fest',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: { toNumber: () => 30 },
        availableSeats: 15,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      };

      const bookingRow = {
        id: 'booking-db-1',
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 3,
        totalPrice: { toNumber: () => 90 },
        bookedAt: currentNow,
        status: 'CONFIRMED' as const,
        event: eventRow,
      };

      const txMock = {
        event: {
          findUnique: vi.fn().mockResolvedValue(eventRow),
          update: vi.fn().mockResolvedValue({ ...eventRow, availableSeats: 20 }),
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue(bookingRow),
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        },
      };

      const prismaMock = {
        booking: {
          findMany: vi.fn().mockResolvedValue([bookingRow]),
        },
        $transaction: vi.fn(async (fn: (tx: typeof txMock) => Promise<unknown>) => fn(txMock)),
      } as unknown as PrismaClient;

      const repository = new PrismaBookingRepository(prismaMock);

      const updatedEvent = await repository.addSeats('event-1', 5);
      expect(updatedEvent.availableSeats).toBe(20);

      const listed = await repository.listByUserId('user-1');
      expect(listed).toHaveLength(1);
      expect(listed[0]?.totalPrice).toBe(90);

      const cancelled = await repository.cancelBookingAtomic({
        bookingId: 'booking-db-1',
        requesterUserId: 'user-1',
        now: currentNow,
      });
      expect(cancelled.status).toBe('CANCELLED');
      expect(txMock.event.update).toHaveBeenCalledWith({
        where: { id: 'event-1' },
        data: { availableSeats: { increment: 3 } },
      });
    });

    it('rejects concurrent seat exhaustion and concurrent double-cancel races inside PrismaBookingRepository', async () => {
      const eventRow = {
        id: 'event-1',
        eventCode: 'EVT-101',
        name: 'Winter Rock Fest',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: { toNumber: () => 30 },
        availableSeats: 2,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      };

      const bookingRow = {
        id: 'booking-db-1',
        userId: 'user-1',
        eventId: 'event-1',
        ticketsCount: 2,
        totalPrice: { toNumber: () => 60 },
        bookedAt: currentNow,
        status: 'CONFIRMED' as const,
        event: eventRow,
      };

      const txRace = {
        event: {
          findUnique: vi.fn().mockResolvedValue(eventRow),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
        booking: {
          findUnique: vi.fn().mockResolvedValue(bookingRow),
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        },
      };

      const prismaRace = {
        $transaction: vi.fn(async (fn: (tx: typeof txRace) => Promise<unknown>) => fn(txRace)),
      } as unknown as PrismaClient;

      const repository = new PrismaBookingRepository(prismaRace);

      await expect(
        repository.bookTicketsAtomic({
          userId: 'user-1',
          eventId: 'event-1',
          ticketsCount: 2,
          now: currentNow,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        repository.cancelBookingAtomic({
          bookingId: 'booking-db-1',
          requesterUserId: 'user-1',
          now: currentNow,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
