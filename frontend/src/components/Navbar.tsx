import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return isActive
    ? 'rounded-md bg-indigo-50 px-3 py-1.5 text-sm font-semibold text-indigo-700'
    : 'rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900';
}

interface NavbarAuthActionsProps {
  userName?: string;
  isAuthenticated: boolean;
  isAdmin: boolean;
  onLogout: () => void;
}

function GuestAuthLinks() {
  return (
    <div className="flex items-center gap-3">
      <Link
        to="/login"
        className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
      >
        Login
      </Link>
      <Link
        to="/register"
        className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        Register
      </Link>
    </div>
  );
}

function NavbarAuthActions({ userName, isAuthenticated, isAdmin, onLogout }: NavbarAuthActionsProps) {
  if (!isAuthenticated || !userName) {
    return <GuestAuthLinks />;
  }

  return (
    <div className="flex items-center gap-3">
      <div className="flex items-center gap-2 text-sm text-slate-700">
        <span className="font-medium">{userName}</span>
        {isAdmin && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            ADMIN
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Logout
      </button>
    </div>
  );
}

function NavbarBrandAndLinks({ isAuthenticated, isAdmin }: { isAuthenticated: boolean; isAdmin: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <Link to="/" className="text-lg font-bold tracking-tight text-slate-900">
        EventHub
      </Link>
      <nav aria-label="Main navigation" className="flex items-center gap-2">
        <NavLink to="/events" className={navLinkClass}>Events</NavLink>
        {isAuthenticated && <NavLink to="/bookings" className={navLinkClass}>My Bookings</NavLink>}
        {isAdmin && <NavLink to="/admin" className={navLinkClass}>Admin</NavLink>}
      </nav>
    </div>
  );
}

export function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <NavbarBrandAndLinks isAuthenticated={isAuthenticated} isAdmin={isAdmin} />
        <NavbarAuthActions
          userName={user?.name}
          isAuthenticated={isAuthenticated}
          isAdmin={isAdmin}
          onLogout={handleLogout}
        />
      </div>
    </header>
  );
}
