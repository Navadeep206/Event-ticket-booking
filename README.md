# Event Ticket Booking System

> Incubyte TDD Kata submission — built end-to-end across 13 phases using strict Test-Driven Development (`Red -> Green -> Refactor`), clean modular architecture, PostgreSQL + Prisma 7 persistence, and a React + Tailwind CSS frontend.

---

## Project Overview & Domain Rules

The **Event Ticket Booking System** lets attendees browse and search upcoming events, book tickets safely without overselling, view their booking history, and cancel eligible reservations, while allowing administrators to create, update, and delete events and allocate additional seats.

### Core Business Invariants
- **Authentication & Roles (`USER`, `ADMIN`):**
  - Passwords hashed with `bcryptjs`; stateless JWT (`HS256`) issued on registration and login.
  - Public registration normalizes emails (`trim().toLowerCase()`), defaults role to `USER`, and rejects attempts to self-assign `ADMIN` (`403 Forbidden`).
  - Admin endpoints enforce both `requireAuth` (`401`) and `requireAdmin` (`403`).
- **Events & Multi-Criteria Search:**
  - Every event carries a canonical uppercase unique `eventCode` (`ConflictError` `409` on duplicate create/update).
  - Public listing (`GET /api/events`) and search (`GET /api/events/search`) strictly return upcoming events (`startsAt > now`) ordered soonest-first.
  - Supports combined filtering by `name` (case-insensitive substring), `venue` (case-insensitive substring), `category` (case-insensitive match), `from`/`to` date range, and `minPrice`/`maxPrice`.
- **Concurrency-Safe Ticket Booking & Cancellation:**
  - Ticket counts must be whole integers `>= 1` and `<= availableSeats`; past or currently-starting events (`startsAt <= now`) cannot be booked.
  - Bookings snapshot `totalPrice` at booking time (`round(ticketPrice * ticketsCount)` to 2 decimal places) and record `bookedAt` and `CONFIRMED` status.
  - `PrismaBookingRepository` executes bookings and cancellations inside `prisma.$transaction` with conditional row-level updates (`availableSeats: { gte: ticketsCount }` and `status: 'CONFIRMED'`) to prevent overselling and double-cancellation under concurrency.
  - Only the booking owner can cancel (`403` otherwise), and only `CONFIRMED` bookings prior to `startsAt` can be cancelled (`409` on double-cancel, `400` after event start); valid cancellation sets `CANCELLED` and restores `ticketsCount` to `availableSeats`.
  - Admin seat additions (`POST /api/events/:id/add-seats`) validate whole numbers `>= 1` and atomically increment `availableSeats`.

---

## Architecture & Repository Layout

```text
.
├── backend/                     # Node.js + TypeScript + Express + Prisma 7 + Vitest
│   ├── prisma/
│   │   ├── schema.prisma        # Role, BookingStatus, User, Event, Booking models
│   │   └── migrations/          # PostgreSQL migrations
│   ├── prisma.config.ts         # Prisma 7 datasource & schema config
│   └── src/
│       ├── config/              # DB singleton (db.ts) & Prisma Decimal helper (prisma.utils.ts)
│       ├── middleware/          # JWT/Admin guards, Zod/AppError handler, request utils
│       ├── modules/
│       │   ├── auth/            # AuthService, PasswordHasher, JwtTokenService, repository, routes
│       │   ├── events/          # EventService, validation, PrismaEventRepository, routes
│       │   └── bookings/        # BookingService, validation/guards, transactional repo, routes
│       ├── tests/
│       │   ├── unit/            # Fast, socket-free unit tests
│       │   └── integration/     # Supertest HTTP tests + live PostgreSQL round-trip test
│       ├── app.ts               # Express app factory with dependency injection
│       └── index.ts             # HTTP server entrypoint
├── frontend/                    # React 19 + Vite + Tailwind CSS v4 + React Router + Vitest
│   └── src/
│       ├── api/                 # Typed fetch wrapper (client.ts) & auth/events/bookings APIs
│       ├── components/          # Navbar, ProtectedRoute/AdminRoute, EventCard, BookTicketsControl, etc.
│       ├── context/             # AuthContext (session persistence & 401 handler)
│       ├── pages/               # EventsDashboardPage, MyBookingsPage, AdminPage, LoginPage, RegisterPage
│       ├── types/               # Frontend API & domain interfaces
│       ├── utils/               # Currency & date formatters
│       └── tests/               # Vitest + React Testing Library component & flow tests
├── docs/
│   ├── phase-reports/           # Engineering reports for Phases 01–13
│   └── screenshots/             # UI screenshot assets & capture checklist
└── prompts/                     # Raw, unedited AI session logs/exports
```

---

## REST API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Health check (`200`) |
| `POST` | `/api/auth/register` | Public | Register a `USER` account (`201`, `400`, `403`, `409`) |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT (`200`, `400`, `401`) |
| `GET` | `/api/events` | Public | List upcoming events (`200`) |
| `GET` | `/api/events/search` | Public | Filter upcoming events (`name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`) |
| `GET` | `/api/events/:id` | Public | Fetch single event details (`200`, `404`) |
| `POST` | `/api/events` | Admin | Create a new event (`201`, `400`, `401`, `403`, `409`) |
| `PUT` | `/api/events/:id` | Admin | Update an existing event (`200`, `400`, `401`, `403`, `404`, `409`) |
| `DELETE` | `/api/events/:id` | Admin | Delete an event (`200`, `401`, `403`, `404`) |
| `POST` | `/api/events/:id/book` | Auth | Book `{ tickets }` for an upcoming event (`201`, `400`, `401`, `404`) |
| `POST` | `/api/events/:id/add-seats` | Admin | Add `{ seats }` to an event (`200`, `400`, `401`, `403`, `404`) |
| `GET` | `/api/bookings/me` | Auth | List authenticated user's bookings (`200`, `401`) |
| `POST` | `/api/bookings/:id/cancel` | Auth | Cancel user's `CONFIRMED` booking before event start (`200`, `400`, `401`, `403`, `404`, `409`) |

---

## Setup & Running Locally

### Prerequisites
- **Node.js** v20+ (verified on `v26.8.2`) and **npm** (`11.19.1`)
- **PostgreSQL** 14+ running locally (default port `5432`)

### 1. Backend Setup & Database Migration
```bash
cd backend
cp .env.example .env
# Edit .env if your PostgreSQL credentials or JWT_SECRET differ

npm install
npm run db:generate
npm run db:migrate -- --name init
npm run dev
```
The backend API listens on `http://localhost:4000` (configurable via `PORT` in `backend/.env`).

### 2. Frontend Setup
In a separate terminal:
```bash
cd frontend
# Optional: cp .env.example .env (Vite proxies /api -> http://localhost:4000 by default)
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 3. Promoting an Admin User (Local Development)
Public registration always assigns `USER` to prevent privilege escalation. To test the `/admin` console locally, register a user via `/register` and promote them in PostgreSQL:
```bash
psql -d event_ticket_booking -c "UPDATE users SET role = 'ADMIN' WHERE email = 'admin@example.com';"
```
Then log out and log back in so your JWT reflects `"role": "ADMIN"`.

### 4. Running Typecheck, Build & Test Suites
```bash
# Backend checks
npm --prefix backend run db:validate
npm --prefix backend run typecheck
npm --prefix backend run build
npm --prefix backend test
npm --prefix backend run test:coverage
npm --prefix backend run test:db        # Requires running local PostgreSQL

# Frontend checks
npm --prefix frontend run typecheck
npm --prefix frontend run build
npm --prefix frontend test
npm --prefix frontend run test:coverage
```

---

## Screenshots

Live browser screenshots are not yet captured in `docs/screenshots/`. See [docs/screenshots/README.md](docs/screenshots/README.md) for the exact screenshot checklist (`01-events-dashboard.png` through `05-auth-login-register.png`) to capture while running the local backend and frontend servers.

---

## Test Report

All automated tests, typechecks, and production builds were verified in Phase 12 (see full breakdown in [docs/phase-reports/phase-12-report.md](docs/phase-reports/phase-12-report.md)):

| Suite | Command | Test Files | Tests Passed | Statement Coverage | Branch Coverage | Function Coverage |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Backend (Unit + Supertest HTTP)** | `npm --prefix backend run test:coverage` | 7 | **61 / 61** | **97.24%** | **89.47%** | **97.41%** |
| **Backend (Live PostgreSQL Round-Trip)** | `npm --prefix backend run test:db` | 1 | **1 / 1** | — | — | — |
| **Frontend (React + RTL + jsdom)** | `npm --prefix frontend run test:coverage` | 8 | **34 / 34** | **96.08%** | **87.50%** | **96.15%** |
| **Total** | — | **16** | **96 / 96** | — | — | — |

- `npm --prefix backend run db:validate`, `typecheck`, and `build`: **Passed** (`0` errors)
- `npm --prefix frontend run typecheck` and `build`: **Passed** (`0` errors, `60` modules bundled)
- **Skipped tests:** `0`

---

## My AI Usage

### AI Tools Used
- **Antigravity** (agentic software engineering workspace) powered by **Gemini** models.

### How AI Was Used Across the Kata
- **Phased Architecture & Planning:** Broke the kata into 13 incremental phases—from repository skeleton and PostgreSQL/Prisma 7 schema design to backend TDD services, Express routes, React frontend modules, coverage audit, and documentation.
- **Test-Driven Development (`Red -> Green -> Refactor`):** Used AI to author failing unit and integration test suites (`auth.service.test.ts`, `auth.middleware.test.ts`, `event.service.test.ts`, `booking.service.test.ts`, `api.routes.integration.test.ts`) before writing domain services, middleware, and controllers, then refactored shared helpers (`prisma.utils.ts`, `request.utils.ts`, `resolveAuthToken`) while keeping tests green.
- **Frontend Implementation & UI Testing:** Built typed API clients, `AuthContext`, Tailwind CSS components (`Navbar`, `EventSearchFilterBar`, `EventCard`, `BookTicketsControl`, `BookingCard`, `AdminEventForm`, `AdminEventRow`), and Vitest + React Testing Library suites.

### Workflow Reflection
- **Acceleration with Verification Discipline:** AI accelerated multi-file TypeScript boilerplate, Zod schemas, and test coverage, while every change was verified by running `tsc --noEmit`, `vite build`, `vitest run --coverage`, and live PostgreSQL round-trip tests rather than assuming correctness.
- **Real Edge Cases Caught:** Working iteratively uncovered subtle issues early—including aligning `prisma` CLI `7.10.1` with `@prisma/client@7.10.1`, expanding `YYYY-MM-DD` date filters to inclusive UTC day bounds (`T23:59:59.999Z`), adding `noValidate` on filter forms so negative prices hit custom alert banners instead of silent browser tooltips, and polyfilling `localStorage` for Node 26 `jsdom` test workers.
- **Raw AI Prompt Logs:** Unedited AI session exports belong in [`prompts/`](prompts/). *(Audit status: `prompts/` currently contains `.gitkeep` only; raw session exports must be saved there prior to creating the final submission bundle.)*

---

## Submission Bundle Verification

Once raw session logs in `prompts/` (and any live screenshots) are saved and all changes are committed:

```bash
git bundle create <your-full-name>.bundle --all
git bundle verify <your-full-name>.bundle
```
