import { toDecimalNumber, type DecimalLike } from '../../config/prisma.utils.js';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { ConflictError, mapPrismaErrorToAppError } from '../../middleware/error.middleware.js';
import type {
  CreateEventData,
  EventRecord,
  EventRepository,
  NormalizedEventFilter,
  UpdateEventData,
} from './event.types.js';

export type PrismaEventRow = {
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

export function mapEventRow(row: PrismaEventRow): EventRecord {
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

function buildUpcomingWhere(
  now: Date,
  filter?: NormalizedEventFilter,
): Prisma.EventWhereInput {
  const startsAtFilter: Prisma.DateTimeFilter<'Event'> = {
    gt: now,
    ...(filter?.from ? { gte: filter.from } : {}),
    ...(filter?.to ? { lte: filter.to } : {}),
  };

  const priceFilter: Prisma.DecimalFilter<'Event'> | undefined =
    filter?.minPrice !== undefined || filter?.maxPrice !== undefined
      ? {
          ...(filter.minPrice !== undefined ? { gte: filter.minPrice } : {}),
          ...(filter.maxPrice !== undefined ? { lte: filter.maxPrice } : {}),
        }
      : undefined;

  return {
    startsAt: startsAtFilter,
    ...(filter?.name ? { name: { contains: filter.name, mode: 'insensitive' } } : {}),
    ...(filter?.venue ? { venue: { contains: filter.venue, mode: 'insensitive' } } : {}),
    ...(filter?.category
      ? { category: { contains: filter.category, mode: 'insensitive' } }
      : {}),
    ...(priceFilter ? { ticketPrice: priceFilter } : {}),
  };
}

/**
 * Prisma-backed implementation of `EventRepository`.
 */
export class PrismaEventRepository implements EventRepository {
  private readonly prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async findById(id: string): Promise<EventRecord | null> {
    const row = await this.prisma.event.findUnique({ where: { id } });
    return row ? mapEventRow(row) : null;
  }

  async findByEventCode(eventCode: string): Promise<EventRecord | null> {
    const row = await this.prisma.event.findUnique({ where: { eventCode } });
    return row ? mapEventRow(row) : null;
  }

  async findUpcoming(now: Date, filter?: NormalizedEventFilter): Promise<EventRecord[]> {
    const rows = await this.prisma.event.findMany({
      where: buildUpcomingWhere(now, filter),
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(mapEventRow);
  }

  async findAll(): Promise<EventRecord[]> {
    const rows = await this.prisma.event.findMany({
      orderBy: { startsAt: 'asc' },
    });
    return rows.map(mapEventRow);
  }

  async create(data: CreateEventData): Promise<EventRecord> {
    try {
      const row = await this.prisma.event.create({ data });
      return mapEventRow(row);
    } catch (error) {
      throw mapPrismaErrorToAppError(error);
    }
  }

  async update(id: string, data: UpdateEventData): Promise<EventRecord> {
    try {
      const row = await this.prisma.event.update({
        where: { id },
        data,
      });
      return mapEventRow(row);
    } catch (error) {
      throw mapPrismaErrorToAppError(error);
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const bookingCount = await tx.booking.count({ where: { eventId: id } });
        if (bookingCount > 0) {
          throw new ConflictError('Cannot delete an event with booking history');
        }
        await tx.event.delete({ where: { id } });
      });
    } catch (error) {
      throw mapPrismaErrorToAppError(error);
    }
  }

  async deleteExpiredWithoutBookings(now: Date): Promise<number> {
    const deleted = await this.prisma.event.deleteMany({
      where: {
        startsAt: { lte: now },
        bookings: { none: {} },
      },
    });
    return deleted.count;
  }
}

