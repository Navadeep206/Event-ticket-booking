import type { EventRecord } from '../events/event.types.js';
import type {
  AddSeatsInput,
  BookingRecord,
  BookingRepository,
  CancelBookingInput,
  CreateBookingInput,
} from './booking.types.js';
import { validateNonEmptyId, validatePositiveWholeNumber } from './booking.validation.js';

/**
 * Ticket booking, seat addition, and cancellation service.
 * Uses an injectable clock (`now`) for deterministic event-start boundary checks.
 */
export class BookingService {
  private readonly bookingRepository: BookingRepository;
  private readonly now: () => Date;

  constructor(bookingRepository: BookingRepository, now: () => Date = () => new Date()) {
    this.bookingRepository = bookingRepository;
    this.now = now;
  }

  async createBooking(input: CreateBookingInput): Promise<BookingRecord> {
    const userId = validateNonEmptyId(input.userId, 'User ID');
    const eventId = validateNonEmptyId(input.eventId, 'Event ID');
    const ticketsCount = validatePositiveWholeNumber(input.ticketsCount, 'Ticket count');

    return this.bookingRepository.bookTicketsAtomic({
      userId,
      eventId,
      ticketsCount,
      now: this.now(),
    });
  }

  async addSeats(input: AddSeatsInput): Promise<EventRecord> {
    const eventId = validateNonEmptyId(input.eventId, 'Event ID');
    const seats = validatePositiveWholeNumber(input.seats, 'Seats count');

    return this.bookingRepository.addSeats(eventId, seats);
  }

  async listUserBookings(userId: string): Promise<BookingRecord[]> {
    const normalizedUserId = validateNonEmptyId(userId, 'User ID');
    return this.bookingRepository.listByUserId(normalizedUserId);
  }

  async cancelBooking(input: CancelBookingInput): Promise<BookingRecord> {
    const bookingId = validateNonEmptyId(input.bookingId, 'Booking ID');
    const requesterUserId = validateNonEmptyId(input.requesterUserId, 'User ID');

    return this.bookingRepository.cancelBookingAtomic({
      bookingId,
      requesterUserId,
      now: this.now(),
    });
  }
}

