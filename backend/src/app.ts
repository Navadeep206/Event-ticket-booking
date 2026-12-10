import cors, { type CorsOptions } from 'cors';
import express, { type Express, type Request, type RequestHandler, type Response } from 'express';
import { getPrismaClient } from './config/db.js';
import { createRequireAuth, requireAdmin } from './middleware/auth.middleware.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.middleware.js';
import { securityHeadersMiddleware } from './middleware/security.middleware.js';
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
  status: 'ok' | 'ready' | 'unavailable';
  service: string;
}

export interface AppDependencies {
  authService?: AuthService;
  eventService?: EventService;
  bookingService?: BookingService;
  tokenService?: TokenService;
  corsOrigin?: CorsOptions['origin'];
  authRateLimiter?: RequestHandler;
  checkReadiness?: () => Promise<void>;
  trustProxy?: boolean | number | string;
}

export function resolveTrustProxy(explicit?: boolean | number | string): boolean | number | string {
  if (explicit !== undefined) {
    return explicit;
  }
  if (process.env.TRUST_PROXY === 'true') {
    return 1;
  }
  return process.env.NODE_ENV === 'production' ? 1 : false;
}

export function resolveCorsOrigin(explicitOrigin?: CorsOptions['origin']): CorsOptions['origin'] {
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
  return { status: 'ok', service: 'event-ticket-booking-backend' };
}

export function healthHandler(_req: Request, res: Response): void {
  res.status(200).json(getHealthStatus());
}

export function createReadinessHandler(checkReadiness?: () => Promise<void>): RequestHandler {
  return async (_req: Request, res: Response): Promise<void> => {
    if (!checkReadiness) {
      res.status(200).json({ status: 'ready', service: 'event-ticket-booking-backend' });
      return;
    }
    try {
      await checkReadiness();
      res.status(200).json({ status: 'ready', service: 'event-ticket-booking-backend' });
    } catch {
      res.status(503).json({ status: 'unavailable', service: 'event-ticket-booking-backend' });
    }
  };
}

function buildServices(deps: AppDependencies, tokenService: TokenService) {
  const needsPrisma = !deps.authService || !deps.eventService || !deps.bookingService;
  const prisma = needsPrisma ? getPrismaClient() : undefined;

  return {
    authService:
      deps.authService ??
      new AuthService(
        new PrismaAuthRepository(prisma!),
        new BcryptPasswordHasher(),
        tokenService,
      ),
    eventService: deps.eventService ?? new EventService(new PrismaEventRepository(prisma!)),
    bookingService:
      deps.bookingService ?? new BookingService(new PrismaBookingRepository(prisma!)),
    checkReadiness:
      deps.checkReadiness ??
      (async () => {
        await getPrismaClient().$queryRaw`SELECT 1`;
      }),
  };
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();
  const trustProxy = resolveTrustProxy(deps.trustProxy);
  if (trustProxy !== false) {
    app.set('trust proxy', trustProxy);
  }
  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(cors({ origin: resolveCorsOrigin(deps.corsOrigin) }));
  app.use(express.json({ limit: '100kb' }));

  const tokenService = deps.tokenService ?? new JwtTokenService();
  const requireAuth = createRequireAuth(tokenService);
  const services = buildServices(deps, tokenService);

  app.get('/health', healthHandler);
  app.get('/health/ready', createReadinessHandler(services.checkReadiness));
  app.use('/api/auth', createAuthRoutes(services.authService, deps.authRateLimiter));
  app.use('/api/events', createEventRoutes(services.eventService, requireAuth, requireAdmin));
  app.use(
    '/api/events',
    createEventBookingRoutes(services.bookingService, requireAuth, requireAdmin),
  );
  app.use('/api/bookings', createBookingRoutes(services.bookingService, requireAuth));
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
