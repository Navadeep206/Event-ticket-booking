import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { disconnectDb, getPrismaClient } from '../../config/db.js';
import { BcryptPasswordHasher } from '../../modules/auth/password.js';
import { JwtTokenService } from '../../modules/auth/token.js';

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

    const afterBookEvent = await request(app).get(`/api/events/${eventId}`);
    expect(afterBookEvent.body.event.availableSeats).toBe(16);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('CANCELLED');

    const afterCancelEvent = await request(app).get(`/api/events/${eventId}`);
    expect(afterCancelEvent.body.event.availableSeats).toBe(20);
  });
});

