import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { cancelBooking, fetchMyBookings } from '../api/bookings.api';
import { ApiError } from '../api/client';
import type { BookingItem } from '../types/booking.types';

function mergeCancelledBooking(
  prev: BookingItem[],
  bookingId: string,
  updated: BookingItem,
): BookingItem[] {
  return prev.map((item) =>
    item.id === bookingId
      ? { ...item, ...updated, event: updated.event ?? item.event }
      : item,
  );
}

function buildCancellationMessage(updated: BookingItem): string {
  const unit = updated.ticketsCount === 1 ? 'seat has' : 'seats have';
  return `Booking ${updated.id} has been cancelled and ${updated.ticketsCount} ${unit} been released.`;
}

export function useMyBookingsLoader(token: string | null) {
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const loadBookings = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setPageError(null);
      try {
        setBookings(await fetchMyBookings(token, signal));
      } catch (error) {
        if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setPageError(
          error instanceof ApiError
            ? error.message
            : 'Unable to load your bookings. Please try again.',
        );
      } finally {
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadBookings(controller.signal);
    return () => controller.abort();
  }, [loadBookings]);

  return { bookings, setBookings, isLoading, pageError, loadBookings };
}

export function useBookingCancellation(
  token: string | null,
  setBookings: Dispatch<SetStateAction<BookingItem[]>>,
) {
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [bookingErrors, setBookingErrors] = useState<Record<string, string>>({});
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  async function handleCancelBooking(bookingId: string) {
    setCancellingId(bookingId);
    setConfirmationMessage(null);
    setBookingErrors((prev) => {
      const next = { ...prev };
      delete next[bookingId];
      return next;
    });
    try {
      const updated = await cancelBooking(bookingId, token);
      setBookings((prev) => mergeCancelledBooking(prev, bookingId, updated));
      setConfirmationMessage(buildCancellationMessage(updated));
    } catch (error) {
      const msg =
        error instanceof ApiError ? error.message : 'Unable to cancel booking. Please try again.';
      setBookingErrors((prev) => ({ ...prev, [bookingId]: msg }));
    } finally {
      setCancellingId(null);
    }
  }

  return { cancellingId, bookingErrors, confirmationMessage, setConfirmationMessage, handleCancelBooking };
}
