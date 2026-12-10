# Phase 04 Report — Event Management & Search/Filter Service (TDD)

**Date:** 2026-12-10  
**Phase:** 04 of 13  
**Scope:** Event domain types, validation & filter normalization, Prisma event repository, `EventService` (create, get, upcoming list, multi-criteria search/filter, update, delete), and unit tests via strict Red -> Green -> Refactor TDD.

---

## 1. Phase Summary & TDD Progression

### Red Phase (Failing Tests First)
- Inspected `backend/prisma/schema.prisma`, `backend/src/generated/prisma/models/Event.ts`, and `backend/src/middleware/error.middleware.ts`.
- Created `backend/src/tests/unit/event.service.test.ts` before any files existed in `backend/src/modules/events/`, covering:
  - Creating events with string trimming, canonical uppercase `eventCode`, duplicate `eventCode` (`ConflictError`), and invalid field validation (`ValidationError`).
  - Listing upcoming events (`startsAt > now`, ordered soonest first, excluding past and exact-now events).
  - Multi-criteria search (`name`, `venue`, `category`, `from`/`to` date range, `minPrice`/`maxPrice`, combined filters, inverted range rejection, and past-event exclusion).
  - Updating events (`NotFoundError` for missing ID, `ConflictError` for stealing another event's `eventCode`, allowing keeping the event's own `eventCode`, `ValidationError` on empty updates).
  - Deleting and fetching events (`NotFoundError` for missing IDs) plus `PrismaEventRepository` `Decimal` -> `number` mapping.
- Ran `npm --prefix backend test` and observed `event.service.test.ts` fail (`Cannot find module '../../modules/events/event.repository.js'`), while the existing 27 tests passed.

### Green Phase (Minimal Implementation)
- Created `backend/src/modules/events/event.types.ts`, `backend/src/modules/events/event.repository.ts`, and `backend/src/modules/events/event.service.ts`.
- Ran `npm --prefix backend test` and observed **5 test files / 38 tests pass**.

### Refactor Phase (Cleanup & Edge-Case Verification)
- Extracted validation and filter normalization helpers from `event.service.ts` into a dedicated `backend/src/modules/events/event.validation.ts` module to keep `EventService` focused on domain orchestration (`ensureUniqueEventCode`, clock injection, CRUD + search).
- Added edge-case coverage verifying `searchEvents` excludes past events even when `filter.from` is earlier than `now` while keeping inclusive `from`/`to` and `minPrice`/`maxPrice` bounds (`39/39` tests passing).

---

## 2. Files Created

- `backend/src/modules/events/event.types.ts`
- `backend/src/modules/events/event.validation.ts`
- `backend/src/modules/events/event.repository.ts`
- `backend/src/modules/events/event.service.ts`
- `backend/src/tests/unit/event.service.test.ts`
- `docs/phase-reports/phase-04-report.md`

---

## 3. Verification Commands & Outputs

- **Red Phase:** `npm --prefix backend test` → **Failed as expected**: `1 failed | 4 passed (5)` (`event.service.test.ts` failed on missing `event.repository.js`; `27/27` prior tests passed).
- **Green Phase:** `npm --prefix backend test` → **Passed**: `5 passed (5)` files, `38/38` tests passed.
- **Post-Refactor Verification:**
  - `npm --prefix backend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
  - `npm --prefix backend run build` (`tsc -p tsconfig.build.json`) → **Passed** (exit `0`).
  - `npm --prefix backend test` → **Passed**: `5` test files, `39/39` tests passed (`event.service.test.ts`: 12, `auth.middleware.test.ts`: 10, `auth.service.test.ts`: 10, `db.test.ts`: 4, `health.test.ts`: 3).
  - `npm --prefix backend run test:coverage` → **Passed**: `39/39` tests passed; `event.service.ts` `97.87%`, `event.validation.ts` `92.59%`, `event.repository.ts` `78.94%`.

---

## 4. Key Decisions & Edge Cases

1. **Prisma `Decimal` to Domain `number` Mapping:**  
   PostgreSQL `DECIMAL(10, 2)` is returned by Prisma 7 as `runtime.Decimal`. `PrismaEventRepository` maps `ticketPrice` via `.toNumber()` into a plain TypeScript `number` on `EventRecord` so `EventService` and callers remain decoupled from Prisma runtime types.
2. **Canonical `eventCode` Normalization:**  
   `normalizeEventCode()` trims whitespace and converts `eventCode` to uppercase (`trim().toUpperCase()`). Duplicate checks run against this canonical form on both create and update, preventing `'evt-101'` vs `'EVT-101'` collisions while allowing an event update to keep its own code.
3. **Upcoming Boundary & Date/Price Range Semantics:**  
   Upcoming queries strictly require `startsAt > now` (events starting at or before `now` are excluded, even if `filter.from` is in the past). `from`/`to` and `minPrice`/`maxPrice` bounds are inclusive, and inverted ranges (`from > to` or `minPrice > maxPrice`) fail with `ValidationError`.
4. **Case-Insensitive Search & Category Filtering:**  
   `name` and `venue` perform case-insensitive substring matching, while `category` performs case-insensitive exact matching on trimmed values.

---

## 5. Readiness Checklist for Phase 05

- [x] `EventService` (`createEvent`, `getEventById`, `listUpcomingEvents`, `searchEvents`, `updateEvent`, `deleteEvent`) implemented via strict Red -> Green -> Refactor TDD
- [x] `PrismaEventRepository` and `event.validation.ts` cleanly separated from domain service
- [x] `typecheck`, `build`, `test`, and `test:coverage` pass with zero errors
- [x] `docs/phase-reports/phase-04-report.md` created and complete
- [ ] Ready for Phase 05: Ticket Booking & Concurrency-Safe Reservation Service (TDD)

