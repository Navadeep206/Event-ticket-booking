import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { ConflictError, NotFoundError } from '../../middleware/error.middleware.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import type {
  AuthRepository,
  CreateUserData,
  UserRecord,
} from '../../modules/auth/auth.types.js';
import { BcryptPasswordHasher } from '../../modules/auth/password.js';
import { JwtTokenService } from '../../modules/auth/token.js';
import { BookingService } from '../../modules/bookings/booking.service.js';
import type {
  BookingRecord,
  BookingRepository,
} from '../../modules/bookings/booking.types.js';
import {
  assertBookingCancellable,
  assertEventOpenForBooking,
  calculateTotalPrice,
} from '../../modules/bookings/booking.validation.js';
import { EventService } from '../../modules/events/event.service.js';
import type {
  CreateEventData,
  EventRecord,
  EventRepository,
  NormalizedEventFilter,
  UpdateEventData,
} from '../../modules/events/event.types.js';

function createTestApp(initialNow = new Date('2026-12-15T10:00:00.000Z')) {
  let currentNow = new Date(initialNow.getTime());
  const usersByEmail = new Map<string, UserRecord>();
  const events = new Map<string, EventRecord>();
  const bookings = new Map<string, BookingRecord>();
  let userSeq = 1;
  let eventSeq = 1;
  let bookingSeq = 1;

  const authRepo: AuthRepository = {
    async findByEmail(email) {
      return usersByEmail.get(email) ?? null;
    },
    async create(data: CreateUserData) {
      const user: UserRecord = {
        id: `user-${userSeq++}`,
        ...data,
        createdAt: new Date(currentNow.getTime()),
      };
      usersByEmail.set(user.email, user);
      return user;
    },
  };

  const eventRepo: EventRepository = {
    async findById(id) {
      const ev = events.get(id);
      return ev ? { ...ev } : null;
    },
    async findByEventCode(code) {
      for (const ev of events.values()) {
        if (ev.eventCode === code) return { ...ev };
      }
      return null;
    },
    async findUpcoming(now: Date, filter?: NormalizedEventFilter) {
      return [...events.values()]
        .filter((ev) => {
          if (ev.startsAt.getTime() <= now.getTime()) return false;
          if (filter?.name && !ev.name.toLowerCase().includes(filter.name.toLowerCase())) {
            return false;
          }
          if (filter?.venue && !ev.venue.toLowerCase().includes(filter.venue.toLowerCase())) {
            return false;
          }
          if (
            filter?.category &&
            !ev.category.toLowerCase().includes(filter.category.toLowerCase())
          ) {
            return false;
          }
          if (filter?.from && ev.startsAt.getTime() < filter.from.getTime()) return false;
          if (filter?.to && ev.startsAt.getTime() > filter.to.getTime()) return false;
          if (filter?.minPrice !== undefined && ev.ticketPrice < filter.minPrice) return false;
          if (filter?.maxPrice !== undefined && ev.ticketPrice > filter.maxPrice) return false;
          return true;
        })
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((ev) => ({ ...ev }));
    },
    async findAll() {
      return [...events.values()]
        .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((ev) => ({ ...ev }));
    },
    async create(data: CreateEventData) {
      const ev: EventRecord = {
        id: `event-${eventSeq++}`,
        ...data,
        createdAt: new Date(currentNow.getTime()),
        updatedAt: new Date(currentNow.getTime()),
      };
      events.set(ev.id, ev);
      return { ...ev };
    },
    async update(id: string, data: UpdateEventData) {
      const existing = events.get(id);
      if (!existing) throw new NotFoundError('Event not found');
      const updated: EventRecord = {
        ...existing,
        ...data,
        updatedAt: new Date(currentNow.getTime()),
      };
      events.set(id, updated);
      return { ...updated };
    },
    async delete(id: string) {
      if ([...bookings.values()].some((booking) => booking.eventId === id)) {
        throw new ConflictError('Cannot delete an event with booking history');
      }
      events.delete(id);
    }
  };

  const bookingRepo: BookingRepository = {
    async bookTicketsAtomic({ userId, eventId, ticketsCount, now }) {
      const ev = events.get(eventId);
      if (!ev) throw new NotFoundError('Event not found');
      assertEventOpenForBooking(ev.startsAt, ev.availableSeats, ticketsCount, now);
      ev.availableSeats -= ticketsCount;
      const booking: BookingRecord = {
        id: `booking-${bookingSeq++}`,
        userId,
        eventId,
        ticketsCount,
        totalPrice: calculateTotalPrice(ev.ticketPrice, ticketsCount),
        bookedAt: new Date(now.getTime()),
        status: 'CONFIRMED',
        event: {
          id: ev.id,
          eventCode: ev.eventCode,
          name: ev.name,
          venue: ev.venue,
          category: ev.category,
          startsAt: ev.startsAt,
          ticketPrice: ev.ticketPrice,
        },
      };
      bookings.set(booking.id, booking);
      return { ...booking };
    },
    async addSeats(eventId: string, seats: number) {
      const ev = events.get(eventId);
      if (!ev) throw new NotFoundError('Event not found');
      ev.availableSeats += seats;
      return { ...ev };
    },
    async listByUserId(userId: string) {
      return [...bookings.values()]
        .filter((b) => b.userId === userId)
        .sort((a, b) => b.bookedAt.getTime() - a.bookedAt.getTime())
        .map((b) => ({ ...b }));
    },
    async cancelBookingAtomic({ bookingId, requesterUserId, now }) {
      const booking = bookings.get(bookingId);
      if (!booking) throw new NotFoundError('Booking not found');
      const ev = events.get(booking.eventId);
      if (!ev) throw new NotFoundError('Event not found');
      assertBookingCancellable({
        bookingUserId: booking.userId,
        requesterUserId,
        status: booking.status,
        eventStartsAt: ev.startsAt,
        now,
      });
      booking.status = 'CANCELLED';
      ev.availableSeats += booking.ticketsCount;
      return { ...booking };
    },
  };

  const tokenService = new JwtTokenService({
    secret: 'integration-test-jwt-secret-32-chars-min',
    expiresInSeconds: 3600,
    now: () => Math.floor(currentNow.getTime() / 1000),
  });
  const passwordHasher = new BcryptPasswordHasher(4);
  const authService = new AuthService(authRepo, passwordHasher, tokenService);
  const eventService = new EventService(eventRepo, () => currentNow);
  const bookingService = new BookingService(bookingRepo, () => currentNow);

  const app = createApp({
    authService,
    eventService,
    bookingService,
    tokenService,
  });

  async function createAdminToken(): Promise<string> {
    const hash = await passwordHasher.hash('AdminPassword123!');
    const admin = await authRepo.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash: hash,
      role: 'ADMIN',
    });
    return tokenService.signToken({
      userId: admin.id,
      email: admin.email,
      role: admin.role,
    });
  }

  return {
    app,
    events,
    bookings,
    createAdminToken,
    setNow: (nextNow: Date) => {
      currentNow = new Date(nextNow.getTime());
    },
  };
}

describe('REST API Integration Tests (Supertest)', () => {
  it('registers, logs in, and enforces auth & admin role guards', async () => {
    const { app, createAdminToken } = createTestApp();

    const registerRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body.user.role).toBe('USER');
    expect(registerRes.body.token).toBeTypeOf('string');

    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(dupRes.status).toBe(409);

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    const userToken = loginRes.body.token as string;

    const unauthCreate = await request(app).post('/api/events').send({});
    expect(unauthCreate.status).toBe(401);
    expect((await request(app).get('/api/events')).status).toBe(401);
    expect((await request(app).get('/api/events/search')).status).toBe(401);
    expect((await request(app).get('/api/events/missing-id')).status).toBe(401);

    const authenticatedList = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);
    expect(authenticatedList.status).toBe(200);
    const authenticatedSearch = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${userToken}`);
    expect(authenticatedSearch.status).toBe(200);

    const userCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'EVT-1',
        name: 'Test',
        venue: 'Hall',
        category: 'Concert',
        startsAt: '2026-12-20T18:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 10,
      });
    expect(userCreate.status).toBe(403);

    const adminToken = await createAdminToken();
    const adminCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'EVT-1',
        name: 'Test',
        venue: 'Hall',
        category: 'Concert',
        startsAt: '2026-12-20T18:00:00.000Z',
        ticketPrice: 50,
        availableSeats: 10,
      });
    expect(adminCreate.status).toBe(201);
    const eventId = adminCreate.body.event.id as string;

    const userUpdate = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ ticketPrice: 60 });
    expect(userUpdate.status).toBe(403);

    const userDelete = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(userDelete.status).toBe(403);

    const userAddSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 10 });
    expect(userAddSeats.status).toBe(403);
  });

  it('supports event CRUD, duplicate eventCode 409, upcoming list, and /api/events/search before /:id', async () => {
    const { app, createAdminToken, events } = createTestApp();
    const adminToken = await createAdminToken();

    // Seed one past event directly to ensure listing/search excludes it
    events.set('past-1', {
      id: 'past-1',
      eventCode: 'PAST-1',
      name: 'Old Jazz',
      venue: 'Blue Note',
      category: 'Concert',
      startsAt: new Date('2026-12-01T18:00:00.000Z'),
      ticketPrice: 30,
      availableSeats: 20,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    const create1 = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'JAZZ-01',
        name: 'Winter Jazz Night',
        venue: 'Grand Hall',
        category: 'Concert',
        startsAt: '2026-12-22T20:00:00.000Z',
        ticketPrice: 45,
        availableSeats: 100,
      });
    expect(create1.status).toBe(201);
    const eventId = create1.body.event.id as string;

    const createDup = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'jazz-01',
        name: 'Duplicate',
        venue: 'Grand Hall',
        category: 'Concert',
        startsAt: '2026-12-23T20:00:00.000Z',
        ticketPrice: 45,
        availableSeats: 100,
      });
    expect(createDup.status).toBe(409);

    const createZeroPrice = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'ZERO-01',
        name: 'Zero Price',
        venue: 'Grand Hall',
        category: 'Concert',
        startsAt: '2026-12-23T20:00:00.000Z',
        ticketPrice: 0,
        availableSeats: 10,
      });
    expect(createZeroPrice.status).toBe(400);

    const createZeroSeats = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'ZERO-02',
        name: 'Zero Seats',
        venue: 'Grand Hall',
        category: 'Concert',
        startsAt: '2026-12-23T20:00:00.000Z',
        ticketPrice: 25,
        availableSeats: 0,
      });
    expect(createZeroSeats.status).toBe(400);

    const listRes = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.events).toHaveLength(1);
    expect(listRes.body.events[0].eventCode).toBe('JAZZ-01');

    // Ensure /api/events/search matches search route, not /:id
    const searchRes = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ name: 'jazz', category: 'con', minPrice: '40', maxPrice: '60' });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events).toHaveLength(1);

    const badSearchRes = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ minPrice: 'abc' });
    expect(badSearchRes.status).toBe(400);

    const badDateSearchRes = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ startDate: 'not-a-date' });
    expect(badDateSearchRes.status).toBe(400);

    const endDateSearchRes = await request(app)
      .get('/api/events/search')
      .set('Authorization', `Bearer ${adminToken}`)
      .query({ endDate: '2026-12-22' });
    expect(endDateSearchRes.status).toBe(200);
    expect(endDateSearchRes.body.events).toHaveLength(1);

    const updateRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 55 });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.event.ticketPrice).toBe(55);

    const deleteRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteRes.status).toBe(200);

    const afterDelete = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(afterDelete.status).toBe(404);
  });

  it('handles ticket booking, seat addition, /api/bookings/me, cancellation ownership, and seat restoration', async () => {
    const { app, createAdminToken, setNow, bookings } = createTestApp();
    const adminToken = await createAdminToken();

    const userARes = await request(app).post('/api/auth/register').send({
      name: 'User A',
      email: 'usera@example.com',
      password: 'Password123!',
    });
    const userAToken = userARes.body.token as string;

    const userBRes = await request(app).post('/api/auth/register').send({
      name: 'User B',
      email: 'userb@example.com',
      password: 'Password123!',
    });
    const userBToken = userBRes.body.token as string;

    const eventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'CONF-99',
        name: 'Tech Summit',
        venue: 'Expo Center',
        category: 'Conference',
        startsAt: '2026-12-25T09:00:00.000Z',
        ticketPrice: 25,
        availableSeats: 5,
      });
    const eventId = eventRes.body.event.id as string;

    // Book 3 tickets
    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ tickets: 3 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.ticketsCount).toBe(3);
    expect(bookRes.body.booking.totalPrice).toBe(75);
    const bookingId = bookRes.body.booking.id as string;

    // Exceed available seats -> 400 and seats unchanged (2 remaining)
    const overbookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ tickets: 4 });
    expect(overbookRes.status).toBe(400);

    // Admin adds 10 seats -> 12 remaining
    const addSeatsRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(addSeatsRes.status).toBe(200);
    expect(addSeatsRes.body.event.availableSeats).toBe(12);

    // User A views /api/bookings/me
    const myBookingsRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body.bookings).toHaveLength(1);

    // User B cannot cancel User A's booking -> 403
    const forbiddenCancel = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userBToken}`);
    expect(forbiddenCancel.status).toBe(403);

    // User A cancels booking -> 200 and seats restored from 12 -> 15
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');

    // Double cancel -> 409
    const doubleCancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(doubleCancelRes.status).toBe(409);

    const eventCheck = await request(app)
      .get(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(eventCheck.body.event.availableSeats).toBe(15);

    const deleteWithBookingHistory = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteWithBookingHistory.status).toBe(409);
    expect(bookings.get(bookingId)?.status).toBe('CANCELLED');

    // Create an event starting in 20 minutes so we can advance clock within JWT TTL
    const soonEventRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'SOON-1',
        name: 'Quick Talk',
        venue: 'Room A',
        category: 'Conference',
        startsAt: '2026-12-15T10:20:00.000Z',
        ticketPrice: 15,
        availableSeats: 10,
      });
    const soonEventId = soonEventRes.body.event.id as string;

    const soonBookRes = await request(app)
      .post(`/api/events/${soonEventId}/book`)
      .set('Authorization', `Bearer ${userAToken}`)
      .send({ tickets: 1 });
    expect(soonBookRes.status).toBe(201);
    const soonBookingId = soonBookRes.body.booking.id as string;

    // Advance clock by 25 minutes (within 1h JWT TTL, past SOON-1 start time)
    setNow(new Date('2026-12-15T10:25:00.000Z'));

    const pastBookRes = await request(app)
      .post(`/api/events/${soonEventId}/book`)
      .set('Authorization', `Bearer ${userBToken}`)
      .send({ tickets: 1 });
    expect(pastBookRes.status).toBe(400);

    // Authenticated attendee list omits SOON-1 now, while Admin list still includes it
    const publicAfterStart = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userAToken}`);
    expect(publicAfterStart.status).toBe(200);
    expect(
      (publicAfterStart.body.events as Array<{ id: string }>).some((e) => e.id === soonEventId),
    ).toBe(false);

    const adminListAll = await request(app)
      .get('/api/events/admin')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminListAll.status).toBe(200);
    expect(
      (adminListAll.body.events as Array<{ id: string }>).some((e) => e.id === soonEventId),
    ).toBe(true);

    const pastCancelRes = await request(app)
      .post(`/api/bookings/${soonBookingId}/cancel`)
      .set('Authorization', `Bearer ${userAToken}`);
    expect(pastCancelRes.status).toBe(400);
  });

  it('returns 400 on malformed JSON and 404 on unknown routes', async () => {
    const { app } = createTestApp();

    const badJsonRes = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken');
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.body.error.code).toBe('INVALID_JSON');

    const unknownRoute = await request(app).get('/api/does-not-exist');
    expect(unknownRoute.status).toBe(404);
  });
});
