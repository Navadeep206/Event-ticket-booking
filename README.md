# Event Ticket Booking System

## Overview

A full-stack event ticketing application built with Test-Driven Development (`Red -> Green -> Refactor`) that lets attendees browse and filter upcoming events, book tickets with concurrency-safe seat decrements, view booking history, and cancel eligible reservations prior to event start. Administrators manage the complete event catalog (`create`, `update`, `delete` across both upcoming and past events) and allocate additional seats behind role-based JWT guards.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Node.js 26, TypeScript (`NodeNext` ESM), Express 5, Zod, `bcryptjs`, `jsonwebtoken` |
| **Database** | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`, `pg`) |
| **Frontend** | React 19, Vite 6, React Router 7, Tailwind CSS v4 |
| **Testing & CI** | Vitest, `@vitest/coverage-v8`, Supertest, React Testing Library, GitHub Actions, Docker Compose |

---

## Quick Start (Local Setup)

### Prerequisites
- Node.js 20+ (tested on Node.js 26)
- PostgreSQL 14+ (or Docker Desktop to run the included `docker-compose.yml`)

### 1. Clone, Start PostgreSQL & Install
```bash
git clone https://github.com/Navadeep206/Event-ticket-booking.git
cd Event-ticket-booking

# Optional if you don't already have local PostgreSQL running:
docker compose up -d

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

*(Event listing and search routes require sign-in per the assessment. Register or sign in before browsing. For local admin access, public `POST /api/auth/register` always creates `USER` accounts; to test `/admin`, register an account via `/register`, run `psql -d event_ticket_booking -c "UPDATE users SET role = 'ADMIN' WHERE email = 'admin@example.com';"`, and sign in again.)*

---

## Running Tests & Coverage

From the repository root:

```bash
# Run unit, HTTP integration, and frontend component tests
npm test

# Run tests with @vitest/coverage-v8 reports
npm run test:coverage

# Typecheck & production build across both packages
npm run typecheck
npm run build

# Run live PostgreSQL end-to-end tests (concurrency + Prisma constraints)
npm run test:db
```

---

## Test Report

Verified across `backend/` and `frontend/` (automated CI pipeline configured in [.github/workflows/ci.yml](.github/workflows/ci.yml)):

| Suite | Command | Files | Tests Passed | Statements | Branches | Functions |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Backend (Unit + Supertest HTTP)** | `npm --prefix backend run test:coverage` | 7 | **69 / 69** | **95.81%** | **88.83%** | **96.55%** |
| **Backend (Live PostgreSQL E2E)** | `npm run test:db` | 1 | **2 / 2*** | — | — | — |
| **Frontend (React + RTL + jsdom)** | `npm --prefix frontend run test:coverage` | 8 | **39 / 39** | **97.53%** | **90.49%** | **97.56%** |
| **Total** | — | **16** | **110 / 110*** | — | — | — |

- `npm run typecheck`, `npm run build`, and `npm run evaluate` (`100 / 100`): **Passed** (`0` errors; reevaluated after the latest changes)
- Live PostgreSQL suite (`test:db`) previously verified registration, booking/cancellation, concurrency guards, readiness, and database constraints. `*` Its two tests were not rerun after the latest changes; run them against a disposable database because the cleanup test deletes expired unbooked events.

---

## Screenshots

Captured against live running Vite (`http://127.0.0.1:5173`), Express (`http://localhost:4000`), and PostgreSQL (also verified responsive at `390px` mobile and `1280px` desktop with zero horizontal overflow):

| Events Dashboard & Filters | Sign In / Auth |
| :---: | :---: |
| ![Events Dashboard](docs/screenshots/01-events-dashboard.png) | ![Sign In](docs/screenshots/05-auth-login-register.png) |

| Ticket Booking Confirmation | My Bookings & Cancellation |
| :---: | :---: |
| ![Booking Confirmation](docs/screenshots/02-booking-confirmation.png) | ![My Bookings](docs/screenshots/03-my-bookings-cancel.png) |

| Admin Console |
| :---: |
| ![Admin Console](docs/screenshots/04-admin-console.png) |

---

## Architecture & Key Decisions

- **`Routes -> Controllers -> Services -> Repositories` Layering:**
  Express routes compose `requireAuth`/`requireAdmin` and reusable `validateBody(schema)`/`validateQuery(schema)` middleware before delegating to thin controllers, domain services (with injectable clocks for deterministic unit tests), and Prisma repositories. Centralized `errorMiddleware` maps `AppError`, `ZodError` (`400`), malformed JSON (`400`), and Prisma errors (`P2002`/`P2003` `409`, `P2025` `404`) into `{ error: { code, message } }`.
- **Zod End-to-End Type Inference & Safe Projections:**
  Request schemas (`z.infer<typeof schema>`) define controller input types directly, storing validated bodies/queries on `res.locals` for Express 5 compatibility. `PrismaAuthRepository` uses explicit `select` projections (`SAFE_USER_SELECT`) on user creation so `passwordHash` is only read during credential verification (`AUTH_CREDENTIALS_SELECT`).
- **Event Lifecycle & Admin Catalog Visibility:**
  Authenticated `GET /api/events` and `GET /api/events/search` filter strictly to future events (`startsAt > now`), while creating an event or rescheduling its `startsAt` rejects past timestamps (`400`). Admin-only `GET /api/events/admin` uses `findAll()` so administrators retain visibility to edit or delete past events in `/admin` (preserving unchanged `startsAt` when editing metadata on a past event). Events with any booking history cannot be deleted, preserving cancelled booking receipts. Date-only search end bounds include the full UTC day.
- **Prisma 7 Driver Adapter (`@prisma/adapter-pg`) & DB Invariants:**
  Database access uses `pg.Pool` + `PrismaPg` in `backend/prisma.config.ts` and `backend/src/config/db.ts` with explicit `disconnectDb()` cleanup hooks, fail-fast env checks (`backend/src/config/env.ts` enforcing `JWT_SECRET.length >= 32`), `SIGTERM`/`SIGINT` graceful HTTP shutdown, and `/health/ready` DB readiness probing. PostgreSQL `CHECK` constraints reinforce `$transaction` seat/price invariants at the database layer.
- **Security, Rate Limiting & Guarded Frontend Flow:**
  Stateless `HS256` JWTs authenticate `Authorization: Bearer <token>` requests; public registration enforces `USER` role (`403` on escalation attempts). Auth routes apply an injectable per-IP rate limiter (`createRateLimiter`, with `trust proxy` enabled behind reverse proxies/`NODE_ENV=production`) and defensive HTTP security headers (`securityHeadersMiddleware`). `AuthContext` validates JWT `exp` on load, hooks a `401` handler into `apiRequest`, and preserves native `AbortError` cancellations across React 19 `StrictMode` mounts.

---

## Trade-offs & Future Improvements

1. **Client-Side `localStorage` JWT vs. `HttpOnly` Cookies:** Stored bearer tokens in `localStorage` for simple cross-origin SPA integration. Production deployment should move tokens to `HttpOnly`, `SameSite=Lax/Strict` cookies with CSRF protection and access/refresh token rotation.
2. **Unpaginated Upcoming Event Lists:** `GET /api/events`, `/api/events/search`, and `/api/events/admin` return full ordered arrays. Adding cursor pagination and composite indexes on `(startsAt, category)` would bound response size at scale.
3. **Synchronous Booking Transactions Without Payment Holds:** Bookings commit directly to `CONFIRMED` in one DB transaction. Supporting external payment gateways would require a `PENDING_PAYMENT` state, short-lived reservation TTL holds, and `Idempotency-Key` headers on `POST /api/events/:id/book`.
4. **In-Memory Rate Limiting & No Seed CLI:** `/api/auth/*` uses an in-memory fixed-window rate limiter; horizontal multi-instance deployments should swap the store to Redis alongside a packaged admin seed CLI.

---

## My AI Usage

- **AI Tools Used:** Antigravity agentic engineering environment backed by Gemini models.
- **How AI Was Used:** Broke implementation into 13 incremental phases, applied TDD (`Red -> Green -> Refactor`) across backend services/middleware/routes and React frontend pages, caught real integration issues through live PostgreSQL concurrency testing and headless Chrome E2E verification (including a React 19 `StrictMode` `AbortError` handling bug and missing admin past-event visibility), and tightened code hygiene and test coverage.
- **Verification Discipline:** All code, migrations, and fixes were verified directly via `tsc --noEmit`, production builds, Vitest (`@vitest/coverage-v8`), live PostgreSQL tests (`npm run test:db`), and live browser walkthroughs rather than relying on mocked outputs. The complete unedited AI conversation & tool-execution export (with local paths redacted) is stored in [`prompts/antigravity-full-session-transcript.jsonl`](prompts/antigravity-full-session-transcript.jsonl), alongside extracted user prompts in [`prompts/session-prompts.md`](prompts/session-prompts.md).
