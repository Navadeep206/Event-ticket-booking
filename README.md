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
npm run db:seed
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

*(Event listing and search routes require sign-in per the assessment. Running `db:seed` idempotently creates local demo accounts — `admin@eventhub.local` (`ADMIN`) and `user@eventhub.local` (`USER`) with default local passcode `DemoPass123!` (configurable via `SEED_*` env vars) — plus 3 sample upcoming events. Public `POST /api/auth/register` always creates `USER` accounts.)*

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

# Run real Chromium Playwright E2E tests (auth, booking seat sync, modal delete)
npm run test:e2e
```

---

## Test Report

Verified across `backend/`, `frontend/`, and `e2e/` (automated CI pipeline configured in [.github/workflows/ci.yml](.github/workflows/ci.yml)):

| Suite | Command | Files | Tests Passed | Statements | Branches | Functions |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Backend (Unit + Supertest HTTP)** | `npm --prefix backend run test:coverage` | 7 | **69 / 69** | **95.48%** | **88.75%** | **95.97%** |
| **Backend (Live PostgreSQL E2E)** | `npm run test:db` | 1 | **3 / 3** | — | — | — |
| **Frontend (React + RTL + jsdom)** | `npm --prefix frontend run test:coverage` | 8 | **39 / 39** | **97.52%** | **90.21%** | **97.76%** |
| **Browser E2E (Playwright + Live Postgres)** | `npm run test:e2e` | 1 | **2 / 2** | — | — | — |
| **Total** | — | **17** | **113 / 113** | — | — | — |

- `npm run typecheck`, `npm run build`, and `npm run evaluate` (`100 / 100`): **Passed** (`0` errors)
- `npm run test:db`: verified registration, booking/cancellation, concurrency guards, readiness, and database constraints against live PostgreSQL (run against a disposable database because the cleanup test deletes expired unbooked events).

---

## Screenshots

Captured against live running Vite (`http://127.0.0.1:5173`), Express (`http://localhost:4000`), and PostgreSQL (verified responsive at `375px` mobile and `1280px` desktop with no horizontal clipping):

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
  Authenticated `GET /api/events` and `GET /api/events/search` filter strictly to future events (`startsAt > now`), while creating an event enforces positive price (`ticketPrice > 0`) and initial capacity (`availableSeats >= 1`); search `minPrice`/`maxPrice` filters still support `0` bounds cleanly. Rescheduling an event's `startsAt` rejects past timestamps (`400`). Admin-only `GET /api/events/admin` uses `findAll()` so administrators retain visibility to edit or delete past events in `/admin` (preserving unchanged `startsAt` when editing metadata on a past event). Events with any booking history cannot be deleted, preserving cancelled booking receipts. Date-only search end bounds include the full UTC day.
- **Prisma 7 Driver Adapter (`@prisma/adapter-pg`) & DB Invariants:**
  Database access uses `pg.Pool` + `PrismaPg` in `backend/prisma.config.ts` and `backend/src/config/db.ts` with explicit `disconnectDb()` cleanup hooks, fail-fast env checks (`backend/src/config/env.ts` enforcing `JWT_SECRET.length >= 32`), `SIGTERM`/`SIGINT` graceful HTTP shutdown, and `/health/ready` DB readiness probing. PostgreSQL `CHECK` constraints reinforce `$transaction` seat/price invariants at the database layer.
- **Security, Rate Limiting & Guarded Frontend Flow:**
  Stateless `HS256` JWTs authenticate `Authorization: Bearer <token>` requests; public registration enforces `USER` role (`403` on escalation attempts). Auth routes apply an injectable per-IP rate limiter (`createRateLimiter`, with `trust proxy` enabled behind reverse proxies/`NODE_ENV=production`) and defensive HTTP security headers (`securityHeadersMiddleware`). `AuthContext` validates JWT `exp` on load, hooks a `401` handler into `apiRequest`, and preserves native `AbortError` cancellations across React 19 `StrictMode` mounts.

---

## Trade-offs & Future Improvements

1. **Client-Side `localStorage` JWT vs. `HttpOnly` Cookies:** Stored bearer tokens in `localStorage` for simple cross-origin SPA integration. Production deployment should move tokens to `HttpOnly`, `SameSite=Lax/Strict` cookies with CSRF protection and access/refresh token rotation.
2. **Unpaginated Upcoming Event Lists:** `GET /api/events`, `/api/events/search`, and `/api/events/admin` return full ordered arrays. Adding cursor pagination and composite indexes on `(startsAt, category)` would bound response size at scale.
3. **Synchronous Booking Transactions Without Payment Holds:** Bookings commit directly to `CONFIRMED` in one DB transaction. Supporting external payment gateways would require a `PENDING_PAYMENT` state, short-lived reservation TTL holds, and `Idempotency-Key` headers on `POST /api/events/:id/book`.
4. **In-Memory Rate Limiting:** `/api/auth/*` uses an in-memory fixed-window rate limiter; horizontal multi-instance deployments should swap the backing store to Redis for shared rate limits across replicas.

---

## My AI Usage

- **AI Tools Used:** Antigravity agentic engineering environment backed by Gemini models.
- **Workflow & Iterative Engineering:** Structured the build across 13 incremental phases (`backend/` + `frontend/`), followed by Staff/Principal Engineer static audits, adversarial HTTP fuzzing against PostgreSQL, live browser responsive verification, and targeted edge-case refactoring (`<= 35` lines/function, zero unused exports/types, strict `tsc --noUnusedLocals --noUnusedParameters`).
- **Verification Discipline:** Every claim, migration, API contract, concurrency boundary, and UI flow was verified directly via live PostgreSQL runs (`npm run test:db`), Vitest coverage (`@vitest/coverage-v8`), `vite build`, and live headless browser inspection rather than assumptions.
- **Prompt & Session Transparency:** All AI-assisted commits carry `Co-authored-by:` trailers (with two leading blank lines). The complete, unedited session history (only local paths and `.env` secrets redacted) is documented in:
  - [`prompts/README.md`](prompts/README.md) — audit guide and redaction policy
  - [`prompts/session-prompts.md`](prompts/session-prompts.md) — indexed, untruncated verbatim prompt archive (`92` prompts)
  - [`prompts/antigravity-full-session-transcript.jsonl`](prompts/antigravity-full-session-transcript.jsonl) — complete raw JSONL transcript (`2,096` events)
