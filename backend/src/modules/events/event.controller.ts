import type { Request, Response } from 'express';
import { z } from 'zod';
import { requireRouteParam } from '../../middleware/request.utils.js';
import {
  getValidatedBody,
  getValidatedQuery,
} from '../../middleware/validate.middleware.js';
import type { EventService } from './event.service.js';

const optionalNumericQuery = z.preprocess((value) => {
  if (value === undefined || value === '') {
    return undefined;
  }
  return Number(value);
}, z.number({ invalid_type_error: 'Price filter must be a valid number' }).finite().nonnegative().optional());

export const createEventBodySchema = z.object({
  eventCode: z.string({ required_error: 'Event code is required' }),
  name: z.string({ required_error: 'Event name is required' }),
  venue: z.string({ required_error: 'Venue is required' }),
  category: z.string({ required_error: 'Category is required' }),
  startsAt: z.union([z.string(), z.date()], {
    required_error: 'Event start date is required',
  }),
  ticketPrice: z.number({ required_error: 'Ticket price is required' }),
  availableSeats: z.number({ required_error: 'Available seats is required' }),
});

export const updateEventBodySchema = createEventBodySchema.partial();

export const searchQuerySchema = z.object({
  name: z.string().optional(),
  venue: z.string().optional(),
  category: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  minPrice: optionalNumericQuery,
  maxPrice: optionalNumericQuery,
});

type CreateEventBody = z.infer<typeof createEventBodySchema>;
type UpdateEventBody = z.infer<typeof updateEventBodySchema>;
type SearchEventQuery = z.infer<typeof searchQuerySchema>;

export class EventController {
  private readonly eventService: EventService;

  constructor(eventService: EventService) {
    this.eventService = eventService;
  }

  listUpcoming = async (_req: Request, res: Response): Promise<void> => {
    const events = await this.eventService.listUpcomingEvents();
    res.status(200).json({ events });
  };

  listAll = async (_req: Request, res: Response): Promise<void> => {
    const events = await this.eventService.listAllEvents();
    res.status(200).json({ events });
  };

  search = async (_req: Request, res: Response): Promise<void> => {
    const { startDate, endDate, ...query } = getValidatedQuery<SearchEventQuery>(res);
    const events = await this.eventService.searchEvents({
      ...query,
      from: query.from ?? startDate,
      to: query.to ?? endDate,
    });
    res.status(200).json({ events });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const id = requireRouteParam(req, 'id', 'Event ID');
    const event = await this.eventService.getEventById(id);
    res.status(200).json({ event });
  };

  create = async (_req: Request, res: Response): Promise<void> => {
    const body = getValidatedBody<CreateEventBody>(res);
    const event = await this.eventService.createEvent(body);
    res.status(201).json({ event });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const id = requireRouteParam(req, 'id', 'Event ID');
    const body = getValidatedBody<UpdateEventBody>(res);
    const event = await this.eventService.updateEvent(id, body);
    res.status(200).json({ event });
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    const id = requireRouteParam(req, 'id', 'Event ID');
    await this.eventService.deleteEvent(id);
    res.status(200).json({ message: 'Event deleted successfully' });
  };
}
