import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { disconnectDb, getPrismaClient } from '../../config/db.js';
import { BcryptPasswordHasher } from '../../modules/auth/password.js';
import { JwtTokenService } from '../../modules/auth/token.js';
import { PrismaEventRepository } from '../../modules/events/event.repository.js';

describe('PostgreSQL + Express End-to-End DB Round-Trip', () => {
  const prisma = getPrismaClient();
  const createdUserIds: string[] = [];
  const createdEventIds: string[] = [];
  const createdBookingIds: string[] = [];

  afterAll(async () => {
    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdEventIds.length > 0) {
      await prisma.event.deleteMany({ where: { id: { in: createdEventIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await disconnectDb();
  });

  it('persists register, admin event creation, ticket booking, and cancellation in PostgreSQL', async () => {
    const app = createApp();
    const uniqueSuffix = Date.now();
    const hasher = new BcryptPasswordHasher(4);
    const tokenService = new JwtTokenService();

    const admin = await prisma.user.create({
      data: {
        name: 'DB Test Admin',
        email: `db-admin-${uniqueSuffix}@example.com`,
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin.id);

    const adminToken = tokenService.signToken({
      userId: admin.id,
      email: admin.email,
      role: admin.role,
    });

    const registerRes = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'DB Test User',
        email: `db-user-${uniqueSuffix}@example.com`,
        password: 'UserPass123!',
      });
    expect(registerRes.status).toBe(201);
    const userToken = registerRes.body.token as string;
    createdUserIds.push(registerRes.body.user.id as string);

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `DB-EVT-${uniqueSuffix}`,
        name: 'DB Roundtrip Concert',
        venue: 'Postgres Hall',
        category: 'Concert',
        startsAt: '2027-01-15T19:00:00.000Z',
        ticketPrice: 42.5,
        availableSeats: 20,
      });
    expect(eventRes.status).toBe(201);
    const eventId = eventRes.body.event.id as string;
    createdEventIds.push(eventId);

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 4 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.totalPrice).toBe(170);
    const bookingId = bookRes.body.booking.id as string;
    createdBookingIds.push(bookingId);

    const afterBookEvent = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterBookEvent.body.event.availableSeats).toBe(16);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');

    const afterCancelEvent = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(afterCancelEvent.body.event.availableSeats).toBe(20);

    const deleteWithHistory = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteWithHistory.status).toBe(409);
    expect(await prisma.booking.findUnique({ where: { id: bookingId } })).toMatchObject({
      status: 'CANCELLED',
    });
  });

  it('prevents overselling under concurrent bookings and maps P2002/P2003/P2025 errors in PostgreSQL', async () => {
    const app = createApp();
    const uniqueSuffix = Date.now() + 1;
    const hasher = new BcryptPasswordHasher(4);
    const tokenService = new JwtTokenService();

    const admin = await prisma.user.create({
      data: {
        name: 'DB Race Admin',
        email: `db-race-admin-${uniqueSuffix}@example.com`,
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin.id);

    const adminToken = tokenService.signToken({
      userId: admin.id,
      email: admin.email,
      role: admin.role,
    });

    const userEmail = `db-race-user-${uniqueSuffix}@example.com`;
    const reg1 = await request(app).post('/api/auth/register').send({
      name: 'Race User',
      email: userEmail,
      password: 'UserPass123!',
    });
    expect(reg1.status).toBe(201);
    const userToken = reg1.body.token as string;
    createdUserIds.push(reg1.body.user.id as string);

    // P2002 duplicate email -> 409
    const dupUserRes = await request(app).post('/api/auth/register').send({
      name: 'Duplicate User',
      email: userEmail,
      password: 'UserPass123!',
    });
    expect(dupUserRes.status).toBe(409);

    const createEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `DB-RACE-${uniqueSuffix}`,
        name: 'Limited Capacity Jazz',
        venue: 'Postgres Chamber',
        category: 'Concert',
        startsAt: '2027-02-15T19:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 5,
      });
    expect(createEventRes.status).toBe(201);
    const raceEventId = createEventRes.body.event.id as string;
    createdEventIds.push(raceEventId);

    // P2002 duplicate eventCode -> 409
    const dupEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `DB-RACE-${uniqueSuffix}`,
        name: 'Duplicate Code',
        venue: 'Other Hall',
        category: 'Concert',
        startsAt: '2027-02-16T19:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 10,
      });
    expect(dupEventRes.status).toBe(409);

    // Two concurrent requests each trying to book 3 out of 5 seats: only one may succeed
    const [bookA, bookB] = await Promise.all([
      request(app)
        .post(`/api/events/${raceEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 }),
      request(app)
        .post(`/api/events/${raceEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 }),
    ]);

    const statuses = [bookA.status, bookB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 400]);

    const winner = bookA.status === 201 ? bookA : bookB;
    createdBookingIds.push(winner.body.booking.id as string);

    const checkSeats = await request(app)
      .get(`/api/events/${raceEventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(checkSeats.body.event.availableSeats).toBe(2);

    // Existing booking history blocks event deletion with a conflict.
    const deleteBookedEventRes = await request(app)
      .delete(`/api/events/${raceEventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteBookedEventRes.status).toBe(409);

    // P2025 / missing record -> 404
    const missingEventRes = await request(app)
      .get('/api/events/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${userToken}`);
    expect(missingEventRes.status).toBe(404);

    // Readiness endpoint verifies live PostgreSQL connectivity
    const readyRes = await request(app).get('/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ready');

    // Database CHECK constraint rejects negative available_seats even below ORM layer
    await expect(
      prisma.event.update({
        where: { id: raceEventId },
        data: { availableSeats: -1 },
      }),
    ).rejects.toThrow();

    // Cancelled booking history preserves receipts, so deleting the event stays blocked (409).
    const cancelWinnerRes = await request(app)
      .post(`/api/bookings/${winner.body.booking.id as string}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelWinnerRes.status).toBe(200);

    const deleteAfterCancelRes = await request(app)
      .delete(`/api/events/${raceEventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteAfterCancelRes.status).toBe(409);
    expect(await prisma.booking.findUnique({ where: { id: winner.body.booking.id as string } }))
      .toMatchObject({ status: 'CANCELLED' });
    expect(await prisma.event.findUnique({ where: { id: raceEventId } })).not.toBeNull();

    // Expired event with zero confirmed bookings is purged cleanly while future events stay intact
    const expiredEvent = await prisma.event.create({
      data: {
        eventCode: `DB-EXP-${uniqueSuffix}`,
        name: 'Expired Show',
        venue: 'Old Stage',
        category: 'Concert',
        startsAt: new Date(Date.now() - 60_000),
        ticketPrice: 10,
        availableSeats: 5,
      },
    });
    createdEventIds.push(expiredEvent.id);

    const eventRepo = new PrismaEventRepository(prisma);
    const purgedCount = await eventRepo.deleteExpiredWithoutBookings(new Date());
    expect(purgedCount).toBeGreaterThanOrEqual(1);
    expect(await prisma.event.findUnique({ where: { id: expiredEvent.id } })).toBeNull();
  });

  it('verifies login, PostgreSQL search filters, add-seats, price snapshots, and IDOR cancellation', async () => {
    const app = createApp();
    const uniqueSuffix = Date.now() + 2;
    const hasher = new BcryptPasswordHasher(4);
    const tokenService = new JwtTokenService();

    const admin = await prisma.user.create({
      data: {
        name: 'DB Search Admin',
        email: `db-search-admin-${uniqueSuffix}@example.com`,
        passwordHash: await hasher.hash('AdminPass123!'),
        role: 'ADMIN',
      },
    });
    createdUserIds.push(admin.id);
    const adminToken = tokenService.signToken({
      userId: admin.id,
      email: admin.email,
      role: admin.role,
    });

    const userAEmail = `db-user-a-${uniqueSuffix}@example.com`;
    const regA = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: `  ${userAEmail.toUpperCase()}  `,
      password: 'UserPass123!',
    });
    const regB = await request(app).post('/api/auth/register').send({
      name: 'User B',
      email: `db-user-b-${uniqueSuffix}@example.com`,
      password: 'UserPass123!',
    });
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    createdUserIds.push(regA.body.user.id as string, regB.body.user.id as string);
    const tokB = regB.body.token as string;

    const loginRes = await request(app).post('/api/auth/login').send({
      email: userAEmail,
      password: 'UserPass123!',
    });
    expect(loginRes.status).toBe(200);
    const tokA = loginRes.body.token as string;

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: `DB-SNAP-${uniqueSuffix}`,
        name: '50% Off Rock Show',
        venue: 'Grand Hall',
        category: 'Rock Concert',
        startsAt: '2027-05-01T20:00:00.000Z',
        ticketPrice: 19.99,
        availableSeats: 5,
      });
    expect(evRes.status).toBe(201);
    const eventId = evRes.body.event.id as string;
    createdEventIds.push(eventId);

    const searchMatch = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${tokA}`)
      .query({ name: '50% Off', category: 'rock', endDate: '2027-05-01', minPrice: '0', maxPrice: '25' });
    expect(searchMatch.status).toBe(200);
    expect(searchMatch.body.events.some((e: { id: string }) => e.id === eventId)).toBe(true);

    const searchEmpty = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${tokA}`)
      .query({ maxPrice: '0' });
    expect(searchEmpty.status).toBe(200);
    expect(searchEmpty.body.events).toEqual([]);

    const badSearch = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${tokA}`)
      .query({ minPrice: '50', maxPrice: '10' });
    expect(badSearch.status).toBe(400);

    expect(
      (
        await request(app)
          .post(`/api/events/${eventId}/add-seats`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ seats: 0 })
      ).status,
    ).toBe(400);

    const addSeatsRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 2 });
    expect(addSeatsRes.status).toBe(200);
    expect(addSeatsRes.body.event.availableSeats).toBe(7);

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${tokA}`)
      .send({ tickets: 3 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.totalPrice).toBe(59.97);
    const bookingId = bookRes.body.booking.id as string;
    createdBookingIds.push(bookingId);

    const updatePriceRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 99.99 });
    expect(updatePriceRes.status).toBe(200);

    const myBookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${tokA}`);
    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body.bookings[0]).toMatchObject({
      id: bookingId,
      totalPrice: 59.97,
      event: { eventCode: `DB-SNAP-${uniqueSuffix}`, name: '50% Off Rock Show' },
    });

    expect(
      (
        await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${tokB}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${tokA}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set('Authorization', `Bearer ${tokA}`)
      ).status,
    ).toBe(409);
  });
});

