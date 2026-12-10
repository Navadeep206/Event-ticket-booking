import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  requireAuthenticatedUserId,
  requireRouteParam,
} from '../../middleware/request.utils.js';
import { getValidatedBody } from '../../middleware/validate.middleware.js';
import type { BookingService } from './booking.service.js';

export const bookTicketsBodySchema = z.object({
  tickets: z.number({ required_error: 'Tickets count is required' }),
});

export const addSeatsBodySchema = z.object({
  seats: z.number({ required_error: 'Seats count is required' }),
});

type BookTicketsBody = z.infer<typeof bookTicketsBodySchema>;
type AddSeatsBody = z.infer<typeof addSeatsBodySchema>;

export class BookingController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  bookTickets = async (req: Request, res: Response): Promise<void> => {
    const userId = requireAuthenticatedUserId(req);
    const eventId = requireRouteParam(req, 'id', 'Event ID');
    const body = getValidatedBody<BookTicketsBody>(res);

    const booking = await this.bookingService.createBooking({
      userId,
      eventId,
      ticketsCount: body.tickets,
    });

    res.status(201).json({ booking });
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const eventId = requireRouteParam(req, 'id', 'Event ID');
    const body = getValidatedBody<AddSeatsBody>(res);

    const event = await this.bookingService.addSeats({
      eventId,
      seats: body.seats,
    });

    res.status(200).json({ event });
  };

  getMyBookings = async (req: Request, res: Response): Promise<void> => {
    const userId = requireAuthenticatedUserId(req);
    const bookings = await this.bookingService.listUserBookings(userId);
    res.status(200).json({ bookings });
  };

  cancelBooking = async (req: Request, res: Response): Promise<void> => {
    const requesterUserId = requireAuthenticatedUserId(req);
    const bookingId = requireRouteParam(req, 'id', 'Booking ID');

    const booking = await this.bookingService.cancelBooking({
      bookingId,
      requesterUserId,
    });

    res.status(200).json({ booking });
  };
}
