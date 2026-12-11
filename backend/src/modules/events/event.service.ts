import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../middleware/error.middleware.js';
import type {
  CreateEventInput,
  EventRecord,
  EventRepository,
  EventSearchFilter,
  UpdateEventInput,
} from './event.types.js';
import {
  normalizeEventSearchFilter,
  validateCreateEventInput,
  validateUpdateEventInput,
} from './event.validation.js';

/**
 * Event management and upcoming event search/filter service.
 * Uses an injectable clock (`now`) for deterministic upcoming-event evaluation.
 */
export class EventService {
  private readonly eventRepository: EventRepository;
  private readonly now: () => Date;

  constructor(eventRepository: EventRepository, now: () => Date = () => new Date()) {
    this.eventRepository = eventRepository;
    this.now = now;
  }

  private async ensureUniqueEventCode(eventCode: string, excludeEventId?: string): Promise<void> {
    const existing = await this.eventRepository.findByEventCode(eventCode);
    if (existing && existing.id !== excludeEventId) {
      throw new ConflictError(`Event code '${eventCode}' already exists`);
    }
  }

  private assertFutureStartDate(startsAt: Date): void {
    if (startsAt.getTime() <= this.now().getTime()) {
      throw new ValidationError('Event start date must be in the future');
    }
  }

  async createEvent(input: CreateEventInput): Promise<EventRecord> {
    const data = validateCreateEventInput(input);
    this.assertFutureStartDate(data.startsAt);
    await this.ensureUniqueEventCode(data.eventCode);
    return this.eventRepository.create(data);
  }

  async getEventById(id: string): Promise<EventRecord> {
    const event = await this.eventRepository.findById(id);
    if (!event) {
      throw new NotFoundError('Event not found');
    }
    return event;
  }

  async listUpcomingEvents(): Promise<EventRecord[]> {
    return this.eventRepository.findUpcoming(this.now());
  }

  async listAllEvents(): Promise<EventRecord[]> {
    return this.eventRepository.findAll();
  }

  async searchEvents(filter: EventSearchFilter = {}): Promise<EventRecord[]> {
    const normalizedFilter = normalizeEventSearchFilter(filter);
    return this.eventRepository.findUpcoming(this.now(), normalizedFilter);
  }

  async updateEvent(id: string, input: UpdateEventInput): Promise<EventRecord> {
    const existing = await this.getEventById(id);
    const data = validateUpdateEventInput(input);

    if (
      data.startsAt !== undefined &&
      data.startsAt.getTime() !== existing.startsAt.getTime()
    ) {
      this.assertFutureStartDate(data.startsAt);
    }

    if (data.eventCode && data.eventCode !== existing.eventCode) {
      await this.ensureUniqueEventCode(data.eventCode, id);
    }

    return this.eventRepository.update(id, data);
  }

  async deleteEvent(id: string): Promise<void> {
    await this.getEventById(id);
    await this.eventRepository.delete(id);
  }

  async purgeExpiredEvents(): Promise<number> {
    if (!this.eventRepository.deleteExpiredWithoutConfirmedBookings) {
      return 0;
    }
    return this.eventRepository.deleteExpiredWithoutConfirmedBookings(this.now());
  }
}
