import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { BookingCard } from '../components/BookingCard';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBanner,
} from '../components/FeedbackStates';
import { useAuth } from '../context/AuthContext';
import { executeCancelBooking, useMyBookings } from '../hooks/useMyBookings';
import type { BookingItem } from '../types/booking.types';

function MyBookingsHeader() {
  return (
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
  );
}

function BookingsListSection({
  bookings,
  isLoading,
  pageError,
  cancellingId,
  bookingErrors,
  now,
  onCancel,
}: {
  bookings: BookingItem[];
  isLoading: boolean;
  pageError: string | null;
  cancellingId: string | null;
  bookingErrors: Record<string, string>;
  now?: Date;
  onCancel: (bookingId: string) => void;
}) {
  if (isLoading) {
    return <LoadingState message="Loading your bookings..." />;
  }
  if (bookings.length === 0 && !pageError) {
    return (
      <EmptyState
        message="You have no bookings yet."
        actionLabel="Browse Upcoming Events"
        actionTo="/events"
      />
    );
  }
  return (
    <div className="space-y-4">
      {bookings.map((booking) => (
        <BookingCard
          key={booking.id}
          booking={booking}
          now={now}
          isCancelling={cancellingId === booking.id}
          errorMessage={bookingErrors[booking.id]}
          onCancel={onCancel}
        />
      ))}
    </div>
  );
}

async function runCancellation(
  bookingId: string,
  token: string | null,
  state: ReturnType<typeof useMyBookings>,
): Promise<void> {
  state.setCancellingId(bookingId);
  state.setConfirmationMessage(null);
  try {
    await executeCancelBooking(
      bookingId,
      token,
      state.setBookings,
      state.setConfirmationMessage,
      state.setBookingErrors,
    );
  } catch (error) {
    const msg =
      error instanceof ApiError ? error.message : 'Unable to cancel booking. Please try again.';
    state.setBookingErrors((prev) => ({ ...prev, [bookingId]: msg }));
  } finally {
    state.setCancellingId(null);
  }
}

export function MyBookingsPage({ now }: { now?: Date } = {}) {
  const { token } = useAuth();
  const state = useMyBookings(token);

  return (
    <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <MyBookingsHeader />
      {state.confirmationMessage && (
        <StatusBanner className="mb-6" onDismiss={() => state.setConfirmationMessage(null)}>
          <span>{state.confirmationMessage}</span>
        </StatusBanner>
      )}
      {state.pageError && (
        <ErrorBanner
          message={state.pageError}
          onRetry={() => void state.loadBookings()}
          className="mb-6"
        />
      )}
      <BookingsListSection
        bookings={state.bookings}
        isLoading={state.isLoading}
        pageError={state.pageError}
        cancellingId={state.cancellingId}
        bookingErrors={state.bookingErrors}
        now={now}
        onCancel={(id) => void runCancellation(id, token, state)}
      />
    </section>
  );
}
