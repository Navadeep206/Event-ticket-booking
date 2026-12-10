import type { BookingItem, CreateBookingResponse } from '../types/booking.types';
import { getStoredAuthToken } from '../context/AuthContext';
import { apiRequest } from './client';

export async function bookEventTickets(
  eventId: string,
  tickets: number,
  token?: string | null,
): Promise<BookingItem> {
  const encodedId = encodeURIComponent(eventId);
  const authToken = token !== undefined ? token : getStoredAuthToken();

  const response = await apiRequest<CreateBookingResponse>(`/events/${encodedId}/book`, {
    method: 'POST',
    body: { tickets },
    token: authToken,
  });

  return response.booking;
}
