import { AdminEventForm } from '../components/AdminEventForm';
import { AdminEventRow } from '../components/AdminEventRow';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  StatusBanner,
} from '../components/FeedbackStates';
import { useAuth } from '../context/AuthContext';
import {
  allocateEventSeats,
  useAdminEventMutations,
  useAdminEventsLoader,
} from '../hooks/useAdminConsole';
import type { EventItem } from '../types/event.types';

function AdminPageHeader() {
  return (
    <div className="mb-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
        Administration
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Admin Console
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Create new events, update event details, remove events, and allocate additional seats.
      </p>
    </div>
  );
}

function AdminEventsListSection({
  events,
  isLoading,
  loadError,
  deletingId,
  onRetry,
  onEdit,
  onDelete,
  onAddSeats,
}: {
  events: EventItem[];
  isLoading: boolean;
  loadError: string | null;
  deletingId: string | null;
  onRetry: () => void;
  onEdit: (event: EventItem) => void;
  onDelete: (eventId: string) => Promise<void>;
  onAddSeats: (eventId: string, seats: number) => Promise<void>;
}) {
  return (
    <div className="mt-8">
      <h2 className="mb-4 text-lg font-bold text-slate-900">Manage Events</h2>
      {loadError && <ErrorBanner message={loadError} onRetry={onRetry} className="mb-4" />}
      {isLoading ? (
        <LoadingState message="Loading manageable events..." />
      ) : events.length === 0 && !loadError ? (
        <EmptyState message="No upcoming events found. Create one above to get started." />
      ) : (
        <div className="space-y-4">
          {events.map((event) => (
            <AdminEventRow
              key={event.id}
              event={event}
              isDeleting={deletingId === event.id}
              onEdit={onEdit}
              onDelete={onDelete}
              onAddSeats={onAddSeats}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminPage() {
  const { token } = useAuth();
  const { events, setEvents, isLoading, loadError, loadEvents } = useAdminEventsLoader(token);
  const mutations = useAdminEventMutations(token, setEvents);

  async function handleAddSeats(eventId: string, seats: number) {
    mutations.setStatusMessage(null);
    await allocateEventSeats(eventId, seats, token, (updated) => {
      setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (mutations.editingEvent?.id === updated.id) mutations.setEditingEvent(updated);
      const unit = seats === 1 ? 'seat' : 'seats';
      mutations.setStatusMessage(
        `Added ${seats} ${unit} to ${updated.name} (now ${updated.availableSeats} available).`,
      );
    });
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <AdminPageHeader />
      {mutations.statusMessage && (
        <StatusBanner className="mb-6" onDismiss={() => mutations.setStatusMessage(null)}>
          <span>{mutations.statusMessage}</span>
        </StatusBanner>
      )}
      <AdminEventForm
        key={mutations.editingEvent?.id ?? 'new'}
        editingEvent={mutations.editingEvent}
        onSubmit={mutations.onSave}
        onCancelEdit={() => mutations.setEditingEvent(null)}
      />
      <AdminEventsListSection
        events={events}
        isLoading={isLoading}
        loadError={loadError}
        deletingId={mutations.deletingId}
        onRetry={() => void loadEvents()}
        onEdit={mutations.setEditingEvent}
        onDelete={mutations.onDelete}
        onAddSeats={handleAddSeats}
      />
    </section>
  );
}
