# Phase 06 Report — REST API Routes, Validation, Error Handling & Integration Tests

**Date:** 2026-12-10  
**Phase:** 06 of 13  
**Scope:** Express RESTful API controllers, routes, Zod request/query validation, CORS, JSON/404/error handling, Supertest HTTP integration tests, and live PostgreSQL end-to-end verification.

---

## 1. Phase Summary & TDD Progression

### Package Installation & Setup
- Installed `cors`, `supertest`, `@types/supertest`, and `@types/cors` in `backend/`.

### Red Phase (Failing Integration Tests First)
- Created `backend/src/tests/integration/api.routes.integration.test.ts` exercising all auth, event, booking, error-handling, and route-ordering requirements via Supertest.
- Ran `npm --prefix backend test` (outside sandbox so Supertest can bind local ephemeral sockets) and observed **4 integration tests fail** (`404` on `/api/auth/register`, `/api/events`, and missing `INVALID_JSON` error handling), while all 54 existing unit tests passed.

### Green Phase (Controllers, Routes, App Wiring)
- Implemented `AuthController` (`backend/src/modules/auth/auth.controller.ts`) and `createAuthRoutes` (`backend/src/modules/auth/auth.routes.ts`):
  - `POST /api/auth/register` (`201`)
  - `POST /api/auth/login` (`200`)
- Implemented `EventController` (`backend/src/modules/events/event.controller.ts`) and `createEventRoutes` (`backend/src/modules/events/event.routes.ts`):
  - `GET /api/events` (`200`)
  - `GET /api/events/search` (`200`, registered **before** `GET /api/events/:id` so `"search"` never matches `:id`)
  - `GET /api/events/:id` (`200` / `404`)
  - `POST /api/events` (`requireAuth`, `requireAdmin` -> `201`)
  - `PUT /api/events/:id` (`requireAuth`, `requireAdmin` -> `200`)
  - `DELETE /api/events/:id` (`requireAuth`, `requireAdmin` -> `200`)
- Implemented `BookingController` (`backend/src/modules/bookings/booking.controller.ts`), `createEventBookingRoutes`, and `createBookingRoutes` (`backend/src/modules/bookings/booking.routes.ts`):
  - `POST /api/events/:id/book` (`requireAuth` -> `201`)
  - `POST /api/events/:id/add-seats` (`requireAuth`, `requireAdmin` -> `200`)
  - `GET /api/bookings/me` (`requireAuth` -> `200`)
  - `POST /api/bookings/:id/cancel` (`requireAuth` -> `200`)
- Enhanced `backend/src/middleware/error.middleware.ts` with `notFoundMiddleware`, malformed JSON `SyntaxError` (`400 INVALID_JSON`) handling, `AppError` mapping (`400`/`401`/`403`/`404`/`409`), `ZodError` mapping (`400 VALIDATION_ERROR`), and safe `500` fallback.
- Wired `createApp(deps?: AppDependencies)` in `backend/src/app.ts` with `cors`, `express.json()`, lazy Prisma wiring, route mounts, and error middleware while keeping `app.ts` free of `app.listen(...)`.

### Refactor Phase & Live PostgreSQL Round-Trip
- Extracted shared `requireRouteParam()` and `requireAuthenticatedUserId()` helpers into `backend/src/middleware/request.utils.ts` to eliminate parameter/user-context boilerplate across controllers.
- Updated the expired-event booking/cancellation scenario in `api.routes.integration.test.ts` to advance the injectable clock within the JWT TTL window and also verify post-start cancellation rejection (`400`).
- Added `backend/src/tests/integration/postgres.roundtrip.dbtest.ts` and `backend/vitest.db.config.ts` (`npm --prefix backend run test:db`) to verify a real Express + Prisma 7 + PostgreSQL round-trip (`register` -> `admin create event` -> `book tickets` -> `cancel booking` -> seat restoration -> cleanup).

---

## 2. Files Created or Modified

### Created
- `backend/src/middleware/request.utils.ts`
- `backend/src/modules/auth/auth.controller.ts`
- `backend/src/modules/auth/auth.routes.ts`
- `backend/src/modules/events/event.controller.ts`
- `backend/src/modules/events/event.routes.ts`
- `backend/src/modules/bookings/booking.controller.ts`
- `backend/src/modules/bookings/booking.routes.ts`
- `backend/src/tests/integration/api.routes.integration.test.ts`
- `backend/src/tests/integration/postgres.roundtrip.dbtest.ts`
- `backend/vitest.db.config.ts`
- `docs/phase-reports/phase-06-report.md`

### Modified
- `backend/package.json` — added `cors`, `@types/cors`, `supertest`, `@types/supertest`, and `test:db` script
- `backend/package-lock.json` — updated lockfile
- `backend/src/middleware/error.middleware.ts` — added `notFoundMiddleware` and malformed JSON `SyntaxError` handling
- `backend/src/app.ts` — wired CORS, JSON parsing, `/api/auth`, `/api/events`, `/api/bookings`, `notFoundMiddleware`, and `errorMiddleware` with optional `AppDependencies` injection

---

## 3. Verification Commands & Outputs

- `npm --prefix backend install cors && npm --prefix backend install -D supertest @types/supertest @types/cors` (outside sandbox) → **Passed**.
- **Red Phase:** `npm --prefix backend test` (outside sandbox) → **Failed as expected**: `1 failed | 6 passed (7)` (`api.routes.integration.test.ts`: 4 failed with `404`; 54 unit tests passed).
- **Post-Refactor Verification:**
  - `npm --prefix backend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
  - `npm --prefix backend run build` (`tsc -p tsconfig.build.json`) → **Passed** (exit `0`).
  - `npm --prefix backend test` (outside sandbox for Supertest socket binding) → **Passed**: `7` test files, `58/58` tests passed (`api.routes.integration.test.ts`: 4, `booking.service.test.ts`: 15, `event.service.test.ts`: 12, `auth.middleware.test.ts`: 10, `auth.service.test.ts`: 10, `db.test.ts`: 4, `health.test.ts`: 3).
  - `npm --prefix backend run test:coverage` (outside sandbox) → **Passed**: `58/58` tests passed; `80.13%` total statement coverage (`app.ts`, all `*.controller.ts`, all `*.routes.ts`, `auth.middleware.ts`, `error.middleware.ts`, `booking.service.ts`, and `booking.validation.ts` at `100%`).
  - `npm --prefix backend run test:db` (outside sandbox against running PostgreSQL on `localhost:5432`) → **Passed**: `1/1` test passed (`postgres.roundtrip.dbtest.ts`).

---

## 4. Key Decisions, Edge Cases & Environment Notes

1. **Route Ordering (`/api/events/search` vs `/api/events/:id`):**  
   In `event.routes.ts`, `router.get('/search', ...)` is explicitly registered before `router.get('/:id', ...)` so `/api/events/search?...` is never interpreted as an `:id` lookup.
2. **Numeric Query Param Parsing:**  
   In `event.controller.ts`, `optionalNumericQuery` converts `''` or `undefined` to `undefined` before `Number(...)` parsing so empty query strings don't coerce to `0`, while invalid values like `?minPrice=abc` fail Zod validation with `400 VALIDATION_ERROR`.
3. **Malformed JSON & Unknown Routes:**  
   Invalid JSON bodies caught by `express.json()` return `400 { error: { code: 'INVALID_JSON', ... } }`, and unmatched routes return `404 { error: { code: 'NOT_FOUND', ... } }`.
4. **Sandbox Socket Constraint:**  
   Supertest opens ephemeral loopback TCP sockets (`127.0.0.1:<port>`), which the restricted sandbox blocks with `EPERM`. Unit tests in `src/tests/unit/` remain 100% socket-free, while Supertest HTTP and PostgreSQL round-trip integration tests run cleanly outside the sandbox.

---

## 5. Readiness Checklist for Phase 07

- [x] All Auth, Event, and Booking REST endpoints wired and enforcing auth/admin guards
- [x] Zod validation, CORS, JSON parsing, 404 fallback, and structured error serialization active
- [x] Supertest HTTP integration tests and live PostgreSQL end-to-end round-trip test pass
- [x] `typecheck`, `build`, `test`, `test:coverage`, and `test:db` pass with zero errors
- [x] `docs/phase-reports/phase-06-report.md` created and complete
- [ ] Ready for Phase 07: Frontend Architecture, API Client, Auth Context & Routing Skeleton

