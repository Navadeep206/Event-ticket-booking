import { getStoredAuthToken } from '../context/AuthContext';
import type {
  BookingItem,
  BookingsListResponse,
  CreateBookingResponse,
} from '../types/booking.types';
import type { EventDetailResponse, EventItem } from '../types/event.types';
import { apiRequest } from './client';

function resolveToken(token?: string | null): string | null {
  return token !== undefined ? token : getStoredAuthToken();
}

export async function bookEventTickets(
  eventId: string,
  tickets: number,
  token?: string | null,
): Promise<BookingItem> {
  const encodedId = encodeURIComponent(eventId);
  const response = await apiRequest<CreateBookingResponse>(`/events/${encodedId}/book`, {
    method: 'POST',
    body: { tickets },
    token: resolveToken(token),
  });

  return response.booking;
}

export async function fetchMyBookings(
  token?: string | null,
  signal?: AbortSignal,
): Promise<BookingItem[]> {
  const response = await apiRequest<BookingsListResponse | BookingItem[]>('/bookings/me', {
    token: resolveToken(token),
    signal,
  });

  return Array.isArray(response) ? response : response.bookings;
}

export async function cancelBooking(
  bookingId: string,
  token?: string | null,
): Promise<BookingItem> {
  const encodedId = encodeURIComponent(bookingId);
  const response = await apiRequest<CreateBookingResponse>(`/bookings/${encodedId}/cancel`, {
    method: 'POST',
    token: resolveToken(token),
  });

  return response.booking;
}

export async function addEventSeats(
  eventId: string,
  seats: number,
  token?: string | null,
): Promise<EventItem> {
  const encodedId = encodeURIComponent(eventId);
  const response = await apiRequest<EventDetailResponse>(`/events/${encodedId}/add-seats`, {
    method: 'POST',
    body: { seats },
    token: resolveToken(token),
  });

  return response.event;
}
