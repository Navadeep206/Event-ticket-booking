import { Route, Routes } from 'react-router-dom';

function PlaceholderHome() {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Phase 01 Scaffold
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          Event Ticket Booking System
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Frontend workspace initialized with React, Vite, Tailwind CSS, React Router, and Vitest.
        </p>
      </div>
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<PlaceholderHome />} />
    </Routes>
  );
}

export default App;

