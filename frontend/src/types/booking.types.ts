type BookingStatus = 'CONFIRMED' | 'CANCELLED';

interface BookingEventSummary {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  ticketPrice: number;
  availableSeats?: number;
}

export interface BookingItem {
  id: string;
  userId: string;
  eventId: string;
  ticketsCount: number;
  totalPrice: number;
  bookedAt: string;
  status: BookingStatus;
  event?: BookingEventSummary;
}

export interface CreateBookingResponse {
  booking: BookingItem;
}

export interface BookingsListResponse {
  bookings: BookingItem[];
}

