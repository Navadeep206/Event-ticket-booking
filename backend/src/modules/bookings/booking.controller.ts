import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  requireAuthenticatedUserId,
  requireRouteParam,
} from '../../middleware/request.utils.js';
import type { BookingService } from './booking.service.js';

const bookTicketsBodySchema = z.object({
  tickets: z.number({ required_error: 'Tickets count is required' }),
});

const addSeatsBodySchema = z.object({
  seats: z.number({ required_error: 'Seats count is required' }),
});

export class BookingController {
  private readonly bookingService: BookingService;

  constructor(bookingService: BookingService) {
    this.bookingService = bookingService;
  }

  bookTickets = async (req: Request, res: Response): Promise<void> => {
    const userId = requireAuthenticatedUserId(req);
    const eventId = requireRouteParam(req, 'id', 'Event ID');
    const body = bookTicketsBodySchema.parse(req.body);

    const booking = await this.bookingService.createBooking({
      userId,
      eventId,
      ticketsCount: body.tickets,
    });

    res.status(201).json({ booking });
  };

  addSeats = async (req: Request, res: Response): Promise<void> => {
    const eventId = requireRouteParam(req, 'id', 'Event ID');
    const body = addSeatsBodySchema.parse(req.body);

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
