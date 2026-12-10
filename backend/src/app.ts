import cors, { type CorsOptions } from 'cors';
import express, { type Express, type Request, type Response } from 'express';
import { getPrismaClient } from './config/db.js';
import { createRequireAuth, requireAdmin } from './middleware/auth.middleware.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware.js';
import { PrismaAuthRepository } from './modules/auth/auth.repository.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import type { TokenService } from './modules/auth/auth.types.js';
import { BcryptPasswordHasher } from './modules/auth/password.js';
import { JwtTokenService } from './modules/auth/token.js';
import { PrismaBookingRepository } from './modules/bookings/booking.repository.js';
import {
  createBookingRoutes,
  createEventBookingRoutes,
} from './modules/bookings/booking.routes.js';
import { BookingService } from './modules/bookings/booking.service.js';
import { PrismaEventRepository } from './modules/events/event.repository.js';
import { createEventRoutes } from './modules/events/event.routes.js';
import { EventService } from './modules/events/event.service.js';

const DEFAULT_DEV_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173'];

export interface HealthResponse {
  status: 'ok';
  service: string;
}

export interface AppDependencies {
  authService?: AuthService;
  eventService?: EventService;
  bookingService?: BookingService;
  tokenService?: TokenService;
  corsOrigin?: CorsOptions['origin'];
}

export function resolveCorsOrigin(
  explicitOrigin?: CorsOptions['origin'],
): CorsOptions['origin'] {
  if (explicitOrigin !== undefined) {
    return explicitOrigin;
  }

  const configured = process.env.CORS_ORIGIN?.trim();
  if (configured) {
    const origins = configured
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    return origins.length === 1 ? origins[0] : origins;
  }

  return process.env.NODE_ENV === 'production' ? false : DEFAULT_DEV_ORIGINS;
}

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    service: 'event-ticket-booking-backend',
  };
}

export function healthHandler(_req: Request, res: Response): void {
  res.status(200).json(getHealthStatus());
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  app.use(cors({ origin: resolveCorsOrigin(deps.corsOrigin) }));
  app.use(express.json());

  app.get('/health', healthHandler);

  const tokenService = deps.tokenService ?? new JwtTokenService();
  const requireAuth = createRequireAuth(tokenService);

  const needsDefaultPrisma =
    !deps.authService || !deps.eventService || !deps.bookingService;
  const prisma = needsDefaultPrisma ? getPrismaClient() : undefined;

  const authService =
    deps.authService ??
    new AuthService(
      new PrismaAuthRepository(prisma!),
      new BcryptPasswordHasher(),
      tokenService,
    );

  const eventService =
    deps.eventService ?? new EventService(new PrismaEventRepository(prisma!));

  const bookingService =
    deps.bookingService ?? new BookingService(new PrismaBookingRepository(prisma!));

  app.use('/api/auth', createAuthRoutes(authService));
  app.use('/api/events', createEventRoutes(eventService, requireAuth, requireAdmin));
  app.use('/api/events', createEventBookingRoutes(bookingService, requireAuth, requireAdmin));
  app.use('/api/bookings', createBookingRoutes(bookingService, requireAuth));

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
