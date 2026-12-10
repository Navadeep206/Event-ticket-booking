# Event Ticket Booking System

## Overview

A full-stack event ticketing application built with TDD that lets users browse and filter upcoming events, book tickets with concurrency-safe seat decrements, manage bookings, and cancel eligible reservations before event start. Administrators manage the event catalog (`create`, `update`, `delete`) and allocate additional seats behind role-based JWT guards.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js 26, TypeScript (`NodeNext` ESM), Express 5, Zod, `bcryptjs`, `jsonwebtoken` |
| **Database** | PostgreSQL, Prisma 7 (`@prisma/adapter-pg`, `pg`) |
| **Frontend** | React 19, Vite 6, React Router 7, Tailwind CSS v4 |
| **Testing & Coverage** | Vitest, `@vitest/coverage-v8`, Supertest, React Testing Library |

---

## Quick Start (Local Setup)

### Prerequisites
- Node.js 20+ (tested on Node.js 26)
- PostgreSQL 14+ running locally

### 1. Clone & Install
```bash
git clone https://github.com/Navadeep206/Event-ticket-booking.git
cd Event-ticket-booking
npm install
```
*(Root `postinstall` installs both `backend/` and `frontend/` dependencies, and `backend/` runs `prisma generate` automatically.)*

### 2. Configure Environment & Run Migrations
```bash
cp backend/.env.example backend/.env
# Update DATABASE_URL, JWT_SECRET, and CORS_ORIGIN in backend/.env if needed

cp frontend/.env.example frontend/.env
# Optional in local dev: Vite proxies /api to http://localhost:4000 when VITE_API_BASE_URL is unset

cd backend
npx prisma migrate dev --name init
cd ..
```

### 3. Start Backend & Frontend Dev Servers
Run in two separate terminals:
```bash
# Terminal 1 — Backend API (http://localhost:4000)
npm --prefix backend run dev

# Terminal 2 — Frontend UI (http://localhost:5173)
npm --prefix frontend run dev
```

*(Optional local admin setup: public `/api/auth/register` always creates `USER` accounts; to test `/admin`, promote a registered user via SQL `UPDATE users SET role = 'ADMIN' WHERE email = 'admin@example.com';` and log in again.)*

---

## Running Tests & Coverage

From the repository root:

```bash
# Run all unit & HTTP/UI integration tests (backend + frontend)
npm test

# Run tests with @vitest/coverage-v8 reports
npm run test:coverage

# Typecheck & build both packages
npm run typecheck
npm run build

# Run live PostgreSQL round-trip integration test (requires running Postgres + backend/.env)
npm run test:db
```

Current verified suite summary:
- **Backend:** 7 test files, 67/67 tests passing (`96.97%` statements, `88.52%` branches, `97.69%` functions), plus live PostgreSQL round-trip suite (`test:db`).
- **Frontend:** 8 test files, 35/35 tests passing (`97.09%` statements, `88.28%` branches, `96.39%` functions).

---

## Architecture & Key Decisions

- **`Routes -> Controllers -> Services -> Repositories` Layering:**
  Express route modules compose `requireAuth`/`requireAdmin` and reusable `validateBody(schema)`/`validateQuery(schema)` middleware before delegating to thin controllers, domain services (pure business rules with injectable clocks for deterministic testing), and Prisma repositories. A centralized `errorMiddleware` maps `AppError` subclasses, `ZodError` (`400`), malformed JSON (`400`), and Prisma errors (`P2002` `409`, `P2025` `404`) into a uniform `{ error: { code, message } }` payload.
- **Zod Type Inference & Safe Projections:**
  Request schemas (`z.infer<typeof schema>`) define controller input types directly, and `res.locals` carries parsed payloads across Express 5 handlers. `PrismaAuthRepository` uses explicit `select` projections (`SAFE_USER_SELECT`) so `passwordHash` is only fetched during credential verification (`AUTH_CREDENTIALS_SELECT`) and never returned on registration or API responses.
- **Prisma 7 Driver Adapter (`@prisma/adapter-pg`):**
  Database access uses Prisma 7's `pg.Pool` + `PrismaPg` adapter configured in `backend/prisma.config.ts` and `backend/src/config/db.ts` with explicit `disconnectPrisma()` pool shutdown hooks and fail-fast env validation (`backend/src/config/env.ts`). Bookings and cancellations run inside `prisma.$transaction` using atomic conditional seat guards (`availableSeats: { gte: ticketsCount }`, `status: 'CONFIRMED'`) to prevent overselling and double-cancellation.
- **JWT Auth & Guarded Frontend Flow:**
  Stateless `HS256` JWTs (`jsonwebtoken`) authenticate `Authorization: Bearer <token>` requests without server session state; public signup rejects `role` escalation (`403`). On the frontend, `AuthContext` persists sessions in `localStorage` and hooks a global `401` handler into `apiRequest` (`frontend/src/api/client.ts`) while React Router guards `/bookings` and `/admin`.

---

## Trade-offs & Future Improvements

1. **Client-Side `localStorage` JWT vs. `HttpOnly` Cookies:** Stored tokens in `localStorage` for simple cross-origin bearer auth during rapid development. Production deployment should move session tokens to `HttpOnly`, `SameSite=Lax/Strict` cookies with CSRF protection and short-lived access + refresh token rotation.
2. **Event Read-Time Upcoming Filtering & No Pagination:** `GET /api/events` and `/api/events/search` return full sorted arrays of upcoming events (`startsAt > now`). As catalog volume grows, adding cursor/offset pagination and composite indexes on `(startsAt, category)` would keep query latency bounded.
3. **Synchronous Booking Transactions Without Payment/Hold State:** Bookings immediately transition from request to `CONFIRMED` inside a DB transaction. Supporting external payment gateways would require an explicit `PENDING_PAYMENT` state with short-lived seat reservation holds (e.g., Redis/DB TTL expiry jobs) and idempotency keys on `POST /api/events/:id/book`.
4. **No Rate Limiting or Automated Seeding CLI:** Added strict CORS allowlists and input validation, but omitted API rate limiting (`express-rate-limit`) and an admin seed command; both should be added prior to public deployment.
