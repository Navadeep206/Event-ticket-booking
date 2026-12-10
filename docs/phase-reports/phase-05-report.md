# Phase 05 Report — Booking, Seat Addition & Cancellation Service (TDD)

**Date:** 2026-12-10  
**Phase:** 05 of 13  
**Scope:** Booking, seat addition, user booking history, and cancellation domain/service layer with Prisma transactional concurrency safety under strict Red -> Green -> Refactor TDD.

---

## 1. Phase Summary & TDD Progression

### Red Phase (Failing Tests First)
- Inspected `backend/prisma/schema.prisma`, `backend/src/generated/prisma/models/Booking.ts`, `backend/src/modules/events/event.types.ts`, and `backend/src/middleware/error.middleware.ts`.
- Created `backend/src/tests/unit/booking.service.test.ts` before any implementation existed in `backend/src/modules/bookings/`, covering:
  - Booking validation (`ticketsCount` whole number `>= 1`, `<= availableSeats`; rejecting `0`, negative, decimal `1.5`, `NaN`, or over-capacity with `ValidationError` while preserving `availableSeats`).
  - Past/started event rejection (`event.startsAt <= now()`) with `ValidationError` and unchanged `availableSeats`.
  - Missing event rejection (`NotFoundError`).
  - Booking creation: decrements `availableSeats`, computes `totalPrice` rounded to 2 decimal places (`19.99 * 3 = 59.97`), snapshots price even if event price changes later, sets `bookedAt` and `CONFIRMED` status.
  - Seat addition (`addSeats`): whole number `>= 1` validation, `NotFoundError` for missing events, and increasing `availableSeats`.
  - Listing user bookings (`listUserBookings`): returns only bookings for `userId`, ordered most recent first.
  - Cancellation (`cancelBooking`): rejects missing booking (`NotFoundError`), non-owner (`ForbiddenError`), started/past event (`ValidationError`), and double cancellation (`ConflictError`) without mutating `availableSeats`; on valid cancellation marks `CANCELLED` and restores `ticketsCount` to `availableSeats`.
- Ran `npm --prefix backend test` and observed `booking.service.test.ts` fail (`Cannot find module '../../modules/bookings/booking.repository.js'`), while all 39 existing tests passed.

### Green Phase (Minimal Implementation)
- Created `backend/src/modules/bookings/booking.types.ts`, `booking.validation.ts`, `booking.repository.ts`, and `booking.service.ts`.
- Ran `npm --prefix backend test` and observed **6 test files / 52 tests pass**.

### Refactor Phase (Cleanup & Transactional Hardening)
- Extracted shared pure domain rule guards (`assertEventOpenForBooking`, `assertBookingCancellable`, `calculateTotalPrice`) into `booking.validation.ts` so `PrismaBookingRepository` uses the same rule checks inside `$transaction`.
- Eliminated an extra post-update `findUnique` query inside `PrismaBookingRepository.cancelBookingAtomic` by constructing the returned `BookingRecord` directly from the locked transaction snapshot after atomic `updateMany` + seat restoration.
- Expanded `booking.service.test.ts` with blank-ID validation checks and mocked `PrismaClient` `$transaction` verification for `addSeats`, `listByUserId`, and `cancelBookingAtomic` (`54/54` tests passing).

---

## 2. Files Created

- `backend/src/modules/bookings/booking.types.ts`
- `backend/src/modules/bookings/booking.validation.ts`
- `backend/src/modules/bookings/booking.repository.ts`
- `backend/src/modules/bookings/booking.service.ts`
- `backend/src/tests/unit/booking.service.test.ts`
- `docs/phase-reports/phase-05-report.md`

---

## 3. Verification Commands & Outputs

- **Red Phase:** `npm --prefix backend test` → **Failed as expected**: `1 failed | 5 passed (6)` (`booking.service.test.ts` failed on missing `booking.repository.js`; `39/39` existing tests passed).
- **Green Phase:** `npm --prefix backend test` → **Passed**: `6 passed (6)` files, `52/52` tests passed.
- **Post-Refactor Verification:**
  - `npm --prefix backend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
  - `npm --prefix backend run build` (`tsc -p tsconfig.build.json`) → **Passed** (exit `0`).
  - `npm --prefix backend test` → **Passed**: `6` test files, `54/54` tests passed (`booking.service.test.ts`: 15, `event.service.test.ts`: 12, `auth.middleware.test.ts`: 10, `auth.service.test.ts`: 10, `db.test.ts`: 4, `health.test.ts`: 3).
  - `npm --prefix backend run test:coverage` → **Passed**: `54/54` tests passed; `booking.service.ts` `100%` Stmts / `100%` Branch / `100%` Lines, `booking.repository.ts` `93.63%`, `booking.validation.ts` `76.19%`.

---

## 4. Key Decisions & Edge Cases

1. **Atomic Conditional Updates Inside `prisma.$transaction`:**  
   - `bookTicketsAtomic` uses `tx.event.updateMany` with `{ id: eventId, availableSeats: { gte: ticketsCount }, startsAt: { gt: now } }` so concurrent booking requests in PostgreSQL cannot oversell seats below zero.
   - `cancelBookingAtomic` uses `tx.booking.updateMany` with `{ id: bookingId, status: 'CONFIRMED' }` before restoring `ticketsCount` so concurrent cancel requests cannot restore seats twice.
2. **Price Snapshot & Currency Rounding:**  
   `calculateTotalPrice(unitPrice, ticketsCount)` multiplies and rounds to 2 decimal places (`Math.round(unitPrice * ticketsCount * 100) / 100`) to prevent binary floating-point drift (e.g., `19.99 * 3 = 59.97`), and persists `totalPrice` on `Booking` so later event price updates never alter historical bookings.
3. **Strict Boundary on `startsAt` vs `now`:**  
   Both booking and cancellation reject when `event.startsAt.getTime() <= now.getTime()`—meaning an event starting right at `now` is treated as already started and cannot be booked or cancelled.
4. **Seat Immutability on Failure:**  
   All invalid counts, missing records, unauthorized cancellations, double-cancellations, and started-event errors abort before mutating `availableSeats`.

---

## 5. Readiness Checklist for Phase 06

- [x] `BookingService` (`createBooking`, `addSeats`, `listUserBookings`, `cancelBooking`) implemented via strict Red -> Green -> Refactor TDD
- [x] Transactional `PrismaBookingRepository` protects against overselling and double-cancellation
- [x] `typecheck`, `build`, `test`, and `test:coverage` pass with zero errors
- [x] `docs/phase-reports/phase-05-report.md` created and complete
- [ ] Ready for Phase 06: Express API Routes, Validation & App Wiring

