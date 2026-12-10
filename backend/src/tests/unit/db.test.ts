import { afterEach, describe, expect, it } from 'vitest';
import {
  createPrismaClient,
  disconnectDb,
  getDatabaseUrl,
  getPgPool,
  getPrismaClient,
} from '../../config/db.js';
import { assertRequiredRuntimeEnv } from '../../config/env.js';
import { BookingStatus, Prisma, Role } from '../../generated/prisma/client.js';

describe('Prisma schema & database config', () => {
  const originalDatabaseUrl = process.env.DATABASE_URL;
  const originalJwtSecret = process.env.JWT_SECRET;

  afterEach(async () => {
    await disconnectDb();
    if (originalDatabaseUrl === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = originalDatabaseUrl;
    }
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it('exports Role and BookingStatus enums matching domain requirements', () => {
    expect(Role).toEqual({
      USER: 'USER',
      ADMIN: 'ADMIN',
    });

    expect(BookingStatus).toEqual({
      CONFIRMED: 'CONFIRMED',
      CANCELLED: 'CANCELLED',
    });
  });

  it('exposes User, Event, and Booking models with expected scalar fields', () => {
    expect(Prisma.ModelName).toEqual({
      User: 'User',
      Event: 'Event',
      Booking: 'Booking',
    });

    expect(Object.keys(Prisma.UserScalarFieldEnum)).toEqual([
      'id',
      'name',
      'email',
      'passwordHash',
      'role',
      'createdAt',
    ]);

    expect(Object.keys(Prisma.EventScalarFieldEnum)).toEqual([
      'id',
      'eventCode',
      'name',
      'venue',
      'category',
      'startsAt',
      'ticketPrice',
      'availableSeats',
      'createdAt',
      'updatedAt',
    ]);

    expect(Object.keys(Prisma.BookingScalarFieldEnum)).toEqual([
      'id',
      'userId',
      'eventId',
      'ticketsCount',
      'totalPrice',
      'bookedAt',
      'status',
    ]);
  });

  it('throws when DATABASE_URL is missing and returns it when configured', () => {
    delete process.env.DATABASE_URL;
    expect(() => getDatabaseUrl()).toThrow('DATABASE_URL environment variable is required');

    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/test_db';
    expect(getDatabaseUrl()).toBe('postgresql://postgres:postgres@localhost:5432/test_db');
  });

  it('creates a PrismaClient with model delegates and disconnects cleanly', async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/test_db';

    const directClient = createPrismaClient();
    expect(directClient.user).toBeDefined();
    expect(directClient.event).toBeDefined();
    expect(directClient.booking).toBeDefined();
    await directClient.$disconnect();

    const singletonA = getPrismaClient();
    const singletonB = getPrismaClient();
    expect(singletonA).toBe(singletonB);
    expect(getPgPool()).toBeDefined();

    await disconnectDb();
    expect(getPgPool()).toBeUndefined();
    const singletonC = getPrismaClient();
    expect(singletonC).not.toBe(singletonA);
  });

  it('fails fast in assertRequiredRuntimeEnv when DATABASE_URL or JWT_SECRET is missing', () => {
    delete process.env.DATABASE_URL;
    delete process.env.JWT_SECRET;
    expect(() => assertRequiredRuntimeEnv()).toThrow(
      'Missing required environment variable(s): DATABASE_URL, JWT_SECRET',
    );

    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/test_db';
    expect(() => assertRequiredRuntimeEnv()).toThrow(
      'Missing required environment variable(s): JWT_SECRET',
    );

    process.env.JWT_SECRET = 'short-secret';
    expect(() => assertRequiredRuntimeEnv()).toThrow(
      'JWT_SECRET must be at least 32 characters long',
    );

    process.env.JWT_SECRET = 'test-secret-value-at-least-32-characters';
    expect(() => assertRequiredRuntimeEnv()).not.toThrow();
  });
});

