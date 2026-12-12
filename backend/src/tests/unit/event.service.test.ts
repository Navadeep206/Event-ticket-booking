import { describe, expect, it, vi } from 'vitest';
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import { PrismaEventRepository } from '../../modules/events/event.repository.js';
import { EventService } from '../../modules/events/event.service.js';
import type {
  CreateEventData,
  EventRecord,
  EventRepository,
  NormalizedEventFilter,
  UpdateEventData,
} from '../../modules/events/event.types.js';

function createInMemoryEventRepository(seed: EventRecord[] = []): EventRepository {
  const events = new Map<string, EventRecord>(seed.map((event) => [event.id, { ...event }]));
  let sequence = seed.length + 1;

  return {
    async findById(id: string): Promise<EventRecord | null> {
      const event = events.get(id);
      return event ? { ...event } : null;
    },

    async findByEventCode(eventCode: string): Promise<EventRecord | null> {
      for (const event of events.values()) {
        if (event.eventCode === eventCode) {
          return { ...event };
        }
      }
      return null;
    },

    async findUpcoming(now: Date, filter?: NormalizedEventFilter): Promise<EventRecord[]> {
      return [...events.values()]
        .filter((event) => {
          if (event.startsAt.getTime() <= now.getTime()) {
            return false;
          }
          if (filter?.name && !event.name.toLowerCase().includes(filter.name.toLowerCase())) {
            return false;
          }
          if (filter?.venue && !event.venue.toLowerCase().includes(filter.venue.toLowerCase())) {
            return false;
          }
          if (
            filter?.category &&
            !event.category.toLowerCase().includes(filter.category.toLowerCase())
          ) {
            return false;
          }
          if (filter?.from && event.startsAt.getTime() < filter.from.getTime()) {
            return false;
          }
          if (filter?.to && event.startsAt.getTime() > filter.to.getTime()) {
            return false;
          }
          if (filter?.minPrice !== undefined && event.ticketPrice < filter.minPrice) {
            return false;
          }
          if (filter?.maxPrice !== undefined && event.ticketPrice > filter.maxPrice) {
            return false;
          }
          return true;
        })
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((event) => ({ ...event }));
    },

    async findAll(): Promise<EventRecord[]> {
      return [...events.values()]
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((event) => ({ ...event }));
    },

    async create(data: CreateEventData): Promise<EventRecord> {
      const timestamp = new Date('2026-12-10T15:00:00.000Z');
      const created: EventRecord = {
        id: `event-${sequence++}`,
        ...data,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      events.set(created.id, created);
      return { ...created };
    },

    async update(id: string, data: UpdateEventData): Promise<EventRecord> {
      const existing = events.get(id);
      if (!existing) {
        throw new Error(`Unexpected missing event ${id}`);
      }
      const updated: EventRecord = {
        ...existing,
        ...data,
        updatedAt: new Date('2026-12-10T16:00:00.000Z'),
      };
      events.set(id, updated);
      return { ...updated };
    },

    async delete(id: string): Promise<void> {
      events.delete(id);
    },
  };
}

describe('EventService (TDD unit tests)', () => {
  const fixedNow = new Date('2026-12-15T10:00:00.000Z');

  function createSubject(seed: EventRecord[] = []) {
    const repo = createInMemoryEventRepository(seed);
    const service = new EventService(repo, () => fixedNow);
    return { repo, service };
  }

  describe('createEvent', () => {
    it('creates an event with trimmed strings and canonical uppercase eventCode', async () => {
      const { service } = createSubject();

      const created = await service.createEvent({
        eventCode: '  rock-2026  ',
        name: '  Winter Rock Fest  ',
        venue: '  Grand Arena  ',
        category: '  Concert ',
        startsAt: '2026-12-20T19:00:00.000Z',
        ticketPrice: 49.99,
        availableSeats: 250,
      });

      expect(created).toMatchObject({
        id: 'event-1',
        eventCode: 'ROCK-2026',
        name: 'Winter Rock Fest',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-20T19:00:00.000Z'),
        ticketPrice: 49.99,
        availableSeats: 250,
      });
    });

    it('rejects duplicate eventCode (case/whitespace normalized) with ConflictError', async () => {
      const { service } = createSubject();

      await service.createEvent({
        eventCode: 'CONF-01',
        name: 'JS Summit',
        venue: 'Tech Hub',
        category: 'Conference',
        startsAt: '2026-12-22T09:00:00.000Z',
        ticketPrice: 120,
        availableSeats: 100,
      });

      await expect(
        service.createEvent({
          eventCode: '  conf-01 ',
          name: 'Another Conf',
          venue: 'Other Hall',
          category: 'Conference',
          startsAt: '2026-12-23T09:00:00.000Z',
          ticketPrice: 80,
          availableSeats: 50,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('rejects invalid event fields with ValidationError', async () => {
      const { service } = createSubject();

      await expect(
        service.createEvent({
          eventCode: '   ',
          name: 'Valid Name',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-1',
          name: '',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-2',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: -5,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-3',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: -1,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-4',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: 10.5,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-PAST',
          name: 'Past Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-10T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-ZERO-PRICE',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 0,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-ZERO-SEATS',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: '2026-12-20T19:00:00.000Z',
          ticketPrice: 25,
          availableSeats: 0,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.createEvent({
          eventCode: 'EVT-5',
          name: 'Show',
          venue: 'Venue',
          category: 'Concert',
          startsAt: 'not-a-valid-date',
          ticketPrice: 25,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });
  });

  describe('listUpcomingEvents', () => {
    it('returns only future events relative to now, sorted soonest first', async () => {
      const seed: EventRecord[] = [
        {
          id: 'past-1',
          eventCode: 'PAST-1',
          name: 'Yesterday Show',
          venue: 'Club A',
          category: 'Concert',
          startsAt: new Date('2026-12-14T20:00:00.000Z'),
          ticketPrice: 20,
          availableSeats: 15,
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
        {
          id: 'exact-now',
          eventCode: 'NOW-1',
          name: 'Starting Exactly Now',
          venue: 'Club A',
          category: 'Concert',
          startsAt: new Date('2026-12-15T10:00:00.000Z'),
          ticketPrice: 20,
          availableSeats: 15,
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
        {
          id: 'future-later',
          eventCode: 'FUT-2',
          name: 'New Year Symphony',
          venue: 'Opera House',
          category: 'Concert',
          startsAt: new Date('2026-12-31T20:00:00.000Z'),
          ticketPrice: 95,
          availableSeats: 300,
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
        {
          id: 'future-soon',
          eventCode: 'FUT-1',
          name: 'City Marathon',
          venue: 'Downtown Park',
          category: 'Sports',
          startsAt: new Date('2026-12-18T07:00:00.000Z'),
          ticketPrice: 35,
          availableSeats: 500,
          createdAt: fixedNow,
          updatedAt: fixedNow,
        },
      ];

      const { service } = createSubject(seed);
      const upcoming = await service.listUpcomingEvents();

      expect(upcoming.map((e) => e.id)).toEqual(['future-soon', 'future-later']);
    });
  });

  describe('searchEvents', () => {
    const seed: EventRecord[] = [
      {
        id: 'past-concert',
        eventCode: 'PAST-C',
        name: 'Indie Night',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-10T20:00:00.000Z'),
        ticketPrice: 40,
        availableSeats: 10,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      },
      {
        id: 'e1',
        eventCode: 'EVT-101',
        name: 'Indie Rock Night',
        venue: 'Grand Arena',
        category: 'Concert',
        startsAt: new Date('2026-12-18T20:00:00.000Z'),
        ticketPrice: 45,
        availableSeats: 120,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      },
      {
        id: 'e2',
        eventCode: 'EVT-102',
        name: 'TypeScript Conf',
        venue: 'Convention Center',
        category: 'Conference',
        startsAt: new Date('2026-12-22T09:00:00.000Z'),
        ticketPrice: 150,
        availableSeats: 80,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      },
      {
        id: 'e3',
        eventCode: 'EVT-103',
        name: 'Winter Indie Acoustic',
        venue: 'Grand Hall',
        category: 'Concert',
        startsAt: new Date('2026-12-28T19:30:00.000Z'),
        ticketPrice: 80,
        availableSeats: 60,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      },
      {
        id: 'e4',
        eventCode: 'EVT-104',
        name: 'Hamlet Live',
        venue: 'Royal Theatre',
        category: 'Theatre',
        startsAt: new Date('2026-12-24T18:00:00.000Z'),
        ticketPrice: 60,
        availableSeats: 40,
        createdAt: fixedNow,
        updatedAt: fixedNow,
      },
    ];

    it('filters by name, venue, category, date range, and price range while excluding past events', async () => {
      const { service } = createSubject(seed);

      const byName = await service.searchEvents({ name: 'indie' });
      expect(byName.map((e) => e.id)).toEqual(['e1', 'e3']);

      const byVenue = await service.searchEvents({ venue: 'grand' });
      expect(byVenue.map((e) => e.id)).toEqual(['e1', 'e3']);

      const byCategory = await service.searchEvents({ category: 'thea' });
      expect(byCategory.map((e) => e.id)).toEqual(['e4']);

      const byDateRange = await service.searchEvents({
        from: '2026-12-20T00:00:00.000Z',
        to: '2026-12-25T00:00:00.000Z',
      });
      expect(byDateRange.map((e) => e.id)).toEqual(['e2', 'e4']);

      const byDateOnlyEnd = await service.searchEvents({ to: '2026-12-24' });
      expect(byDateOnlyEnd.map((e) => e.id)).toEqual(['e1', 'e2', 'e4']);

      const byPriceRange = await service.searchEvents({
        minPrice: 50,
        maxPrice: 90,
      });
      expect(byPriceRange.map((e) => e.id)).toEqual(['e4', 'e3']);

      const combined = await service.searchEvents({
        name: 'indie',
        venue: 'arena',
        category: 'concert',
        minPrice: 40,
        maxPrice: 60,
      });
      expect(combined.map((e) => e.id)).toEqual(['e1']);
    });

    it('rejects inverted date or price filter ranges with ValidationError', async () => {
      const { service } = createSubject(seed);

      await expect(
        service.searchEvents({
          from: '2026-12-25T00:00:00.000Z',
          to: '2026-12-20T00:00:00.000Z',
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        service.searchEvents({
          minPrice: 100,
          maxPrice: 50,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('still excludes past events even when filter.from is in the past and supports inclusive bounds', async () => {
      const { service } = createSubject(seed);

      const results = await service.searchEvents({
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-24T18:00:00.000Z',
        minPrice: 45,
        maxPrice: 60,
      });

      expect(results.map((e) => e.id)).toEqual(['e1', 'e4']);
    });
  });

  describe('updateEvent', () => {
    it('updates allowed fields and permits keeping the event’s own eventCode', async () => {
      const { service } = createSubject();
      const created = await service.createEvent({
        eventCode: 'EVT-200',
        name: 'Original Show',
        venue: 'Old Venue',
        category: 'Concert',
        startsAt: '2026-12-20T19:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 100,
      });

      const updated = await service.updateEvent(created.id, {
        eventCode: ' evt-200 ',
        name: 'Updated Show',
        ticketPrice: 65.5,
      });

      expect(updated.eventCode).toBe('EVT-200');
      expect(updated.name).toBe('Updated Show');
      expect(updated.ticketPrice).toBe(65.5);
      expect(updated.venue).toBe('Old Venue');
    });

    it('rejects updating a missing event with NotFoundError and duplicate eventCode with ConflictError', async () => {
      const { service } = createSubject();

      await expect(
        service.updateEvent('missing-id', { name: 'New Name' }),
      ).rejects.toBeInstanceOf(NotFoundError);

      const first = await service.createEvent({
        eventCode: 'EVT-A',
        name: 'Event A',
        venue: 'Venue A',
        category: 'Sports',
        startsAt: '2026-12-20T19:00:00.000Z',
        ticketPrice: 30,
        availableSeats: 50,
      });
      const second = await service.createEvent({
        eventCode: 'EVT-B',
        name: 'Event B',
        venue: 'Venue B',
        category: 'Sports',
        startsAt: '2026-12-21T19:00:00.000Z',
        ticketPrice: 40,
        availableSeats: 60,
      });

      await expect(
        service.updateEvent(second.id, { eventCode: first.eventCode }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('rejects empty update payload with ValidationError', async () => {
      const { service } = createSubject();
      const created = await service.createEvent({
        eventCode: 'EVT-EMPTY',
        name: 'Show',
        venue: 'Venue',
        category: 'Concert',
        startsAt: '2026-12-20T19:00:00.000Z',
        ticketPrice: 30,
        availableSeats: 50,
      });

      await expect(service.updateEvent(created.id, {})).rejects.toBeInstanceOf(ValidationError);
      await expect(
        service.updateEvent(created.id, { startsAt: '2026-12-01T10:00:00.000Z' }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('allows editing name of an existing past event when startsAt is unchanged', async () => {
      const pastSeed: EventRecord = {
        id: 'evt-past-1',
        eventCode: 'PAST-1',
        name: 'Old Past Event',
        venue: 'Old Hall',
        category: 'Concert',
        startsAt: new Date('2026-12-01T10:00:00.000Z'),
        ticketPrice: 20,
        availableSeats: 5,
        createdAt: new Date('2026-11-01T10:00:00.000Z'),
        updatedAt: new Date('2026-11-01T10:00:00.000Z'),
      };
      const { service } = createSubject([pastSeed]);

      const updated = await service.updateEvent(pastSeed.id, {
        name: 'Renamed Past Event',
        startsAt: pastSeed.startsAt,
      });

      expect(updated.name).toBe('Renamed Past Event');
    });
  });

  describe('deleteEvent & getEventById', () => {
    it('retrieves and deletes an existing event, and throws NotFoundError for missing IDs', async () => {
      const { service } = createSubject();
      const created = await service.createEvent({
        eventCode: 'EVT-DEL',
        name: 'Deletable Show',
        venue: 'Club Z',
        category: 'Concert',
        startsAt: '2026-12-20T19:00:00.000Z',
        ticketPrice: 25,
        availableSeats: 40,
      });

      const found = await service.getEventById(created.id);
      expect(found.id).toBe(created.id);

      await service.deleteEvent(created.id);

      await expect(service.getEventById(created.id)).rejects.toBeInstanceOf(NotFoundError);
      await expect(service.deleteEvent(created.id)).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('PrismaEventRepository mapping', () => {
    it('maps Prisma Decimal ticketPrice to number and passes filter conditions cleanly', async () => {
      const prismaRow = {
        id: 'db-evt-1',
        eventCode: 'DB-100',
        name: 'Live Jazz',
        venue: 'Blue Note',
        category: 'Concert',
        startsAt: new Date('2026-12-24T20:00:00.000Z'),
        ticketPrice: { toNumber: () => 75.5 },
        availableSeats: 90,
        createdAt: new Date('2026-12-10T10:00:00.000Z'),
        updatedAt: new Date('2026-12-10T10:00:00.000Z'),
      };

      const findMany = vi.fn().mockResolvedValue([prismaRow]);
      const findUnique = vi.fn().mockResolvedValue(prismaRow);
      const create = vi.fn().mockResolvedValue(prismaRow);
      const update = vi.fn().mockResolvedValue({ ...prismaRow, name: 'Updated Jazz' });
      const del = vi.fn().mockResolvedValue(prismaRow);
      const bookingCountZero = vi.fn().mockResolvedValue(0);
      const mockPrisma = {
        event: {
          findMany,
          findUnique,
          create,
          update,
          delete: del,
        },
        booking: {
          count: bookingCountZero,
        },
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
          fn({
            event: { delete: del },
            booking: { count: bookingCountZero },
          }),
      } as unknown as PrismaClient;

      const repository = new PrismaEventRepository(mockPrisma);

      const byId = await repository.findById('db-evt-1');
      expect(byId?.ticketPrice).toBe(75.5);

      const byCode = await repository.findByEventCode('DB-100');
      expect(byCode?.eventCode).toBe('DB-100');

      const results = await repository.findUpcoming(fixedNow, {
        name: 'jazz',
        venue: 'Blue',
        category: 'Concert',
        from: new Date('2026-12-20T00:00:00.000Z'),
        to: new Date('2026-12-30T00:00:00.000Z'),
        minPrice: 50,
        maxPrice: 100,
      });
      expect(results).toHaveLength(1);
      expect(results[0]?.ticketPrice).toBe(75.5);
      expect(findMany).toHaveBeenCalledTimes(1);

      const created = await repository.create({
        eventCode: 'DB-100',
        name: 'Live Jazz',
        venue: 'Blue Note',
        category: 'Concert',
        startsAt: prismaRow.startsAt,
        ticketPrice: 75.5,
        availableSeats: 90,
      });
      expect(created.id).toBe('db-evt-1');

      const updated = await repository.update('db-evt-1', { name: 'Updated Jazz' });
      expect(updated.name).toBe('Updated Jazz');

      const allEvents = await repository.findAll();
      expect(allEvents).toHaveLength(1);

      await repository.delete('db-evt-1');
      expect(del).toHaveBeenCalledWith({ where: { id: 'db-evt-1' } });
    });

    it('maps Prisma P2002 to ConflictError and P2025 to NotFoundError in PrismaEventRepository', async () => {
      const p2002 = new Prisma.PrismaClientKnownRequestError('Unique constraint', {
        code: 'P2002',
        clientVersion: '7.10.1',
        meta: { target: ['event_code'] },
      });
      const p2025 = new Prisma.PrismaClientKnownRequestError('Missing record', {
        code: 'P2025',
        clientVersion: '7.10.1',
      });

      const bookingCountZero = vi.fn().mockResolvedValue(0);
      const eventDeleteMissing = vi.fn().mockRejectedValue(p2025);
      const mockPrisma = {
        event: {
          findMany: vi.fn(),
          findUnique: vi.fn(),
          create: vi.fn().mockRejectedValue(p2002),
          update: vi.fn().mockRejectedValue(p2025),
          delete: eventDeleteMissing,
        },
        booking: {
          count: bookingCountZero,
        },
        $transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
          fn({
            event: { delete: eventDeleteMissing },
            booking: { count: bookingCountZero },
          }),
      } as unknown as PrismaClient;

      const repository = new PrismaEventRepository(mockPrisma);

      await expect(
        repository.create({
          eventCode: 'DUP-1',
          name: 'Show',
          venue: 'Hall',
          category: 'Concert',
          startsAt: fixedNow,
          ticketPrice: 20,
          availableSeats: 10,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(repository.update('missing-id', { name: 'New' })).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(repository.delete('missing-id')).rejects.toBeInstanceOf(NotFoundError);

      bookingCountZero.mockResolvedValueOnce(2);
      await expect(repository.delete('booked-evt-id')).rejects.toBeInstanceOf(ConflictError);

      const serviceWithoutPurge = new EventService(createInMemoryEventRepository());
      expect(await serviceWithoutPurge.purgeExpiredEvents()).toBe(0);

      const purgeMock = vi.fn().mockResolvedValue(3);
      const repoWithPurge = { ...createInMemoryEventRepository(), deleteExpiredWithoutBookings: purgeMock };
      const serviceWithPurge = new EventService(repoWithPurge, () => fixedNow);
      expect(await serviceWithPurge.purgeExpiredEvents()).toBe(3);
      expect(purgeMock).toHaveBeenCalledWith(fixedNow);
    });
  });
});
