import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function AdminRoute() {
  const { isAuthenticated, isAdmin } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!isAdmin) {
    return (
      <section className="mx-auto max-w-lg px-4 py-12">
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center shadow-sm"
        >
          <h1 className="text-xl font-bold text-rose-900">Admin Access Required</h1>
          <p className="mt-2 text-sm text-rose-700">
            You do not have permission to view the admin dashboard.
          </p>
          <Link
            to="/events"
            className="mt-4 inline-block rounded-lg bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
          >
            Back to Events
          </Link>
        </div>
      </section>
    );
  }

  return <Outlet />;
}

