import { Router, type RequestHandler } from 'express';
import { validateBody } from '../../middleware/validate.middleware.js';
import {
  addSeatsBodySchema,
  BookingController,
  bookTicketsBodySchema,
} from './booking.controller.js';
import type { BookingService } from './booking.service.js';

export function createEventBookingRoutes(
  bookingService: BookingService,
  requireAuth: RequestHandler,
  requireAdmin: RequestHandler,
): Router {
  const router = Router();
  const controller = new BookingController(bookingService);

  router.post(
    '/:id/book',
    requireAuth,
    validateBody(bookTicketsBodySchema),
    controller.bookTickets,
  );
  router.post(
    '/:id/add-seats',
    requireAuth,
    requireAdmin,
    validateBody(addSeatsBodySchema),
    controller.addSeats,
  );

  return router;
}

export function createBookingRoutes(
  bookingService: BookingService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();
  const controller = new BookingController(bookingService);

  router.get('/me', requireAuth, controller.getMyBookings);
  router.post('/:id/cancel', requireAuth, controller.cancelBooking);

  return router;
}
