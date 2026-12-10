import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cancelBooking, fetchMyBookings } from '../api/bookings.api';
import { ApiError } from '../api/client';
import { BookingCard } from '../components/BookingCard';
import { useAuth } from '../context/AuthContext';
import type { BookingItem } from '../types/booking.types';

interface MyBookingsPageProps {
  now?: Date;
}

export function MyBookingsPage({ now }: MyBookingsPageProps = {}) {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [bookingErrors, setBookingErrors] = useState<Record<string, string>>({});
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(null);

  const loadBookings = useCallback(
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setPageError(null);
      try {
        const items = await fetchMyBookings(token, signal);
        setBookings(items);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        setPageError(
          error instanceof ApiError
            ? error.message
            : 'Unable to load your bookings. Please try again.',
        );
      } finally {
        setIsLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadBookings(controller.signal);
    return () => controller.abort();
  }, [loadBookings]);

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
      setBookings((prev) =>
        prev.map((item) =>
          item.id === bookingId
            ? {
                ...item,
                ...updated,
                event: updated.event ?? item.event,
              }
            : item,
        ),
      );
      setConfirmationMessage(
        `Booking ${updated.id} has been cancelled and ${updated.ticketsCount} ${
          updated.ticketsCount === 1 ? 'seat has' : 'seats have'
        } been released.`,
      );
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Unable to cancel booking. Please try again.';
      setBookingErrors((prev) => ({
        ...prev,
        [bookingId]: message,
      }));
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
            Account History
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My Bookings
          </h1>
        </div>
        <Link
          to="/events"
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Browse Events
        </Link>
      </div>

      {confirmationMessage && (
        <div
          role="status"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <span>{confirmationMessage}</span>
          <button
            type="button"
            onClick={() => setConfirmationMessage(null)}
            className="text-xs font-semibold text-emerald-800 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {pageError && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => void loadBookings()}
            className="rounded-md bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading ? (
        <div
          role="status"
          className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm"
        >
          Loading your bookings...
        </div>
      ) : bookings.length === 0 && !pageError ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700">You have no bookings yet.</p>
          <Link
            to="/events"
            className="mt-4 inline-block rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Browse Upcoming Events
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              now={now}
              isCancelling={cancellingId === booking.id}
              errorMessage={bookingErrors[booking.id]}
              onCancel={(id) => void handleCancelBooking(id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

