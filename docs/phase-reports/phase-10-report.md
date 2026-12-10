# Phase 10 Report — "My Bookings" Page & Booking Cancellation

**Date:** 2026-12-10  
**Phase:** 10 of 13  
**Scope:** User bookings listing & cancellation API functions, `BookingCard`, `MyBookingsPage`, protected `/bookings` route wiring, and Vitest component tests.

---

## 1. Phase Summary & What Was Built

- **Bookings API Extensions (`frontend/src/types/booking.types.ts`, `frontend/src/api/bookings.api.ts`):**
  - Extended `BookingEventSummary` with optional `availableSeats?: number`.
  - Added `fetchMyBookings(token?, signal?)` calling `GET /api/bookings/me` and normalizing either `{ bookings: [...] }` or raw array responses cleanly.
  - Added `cancelBooking(bookingId, token?)` calling `POST /api/bookings/${encodeURIComponent(bookingId)}/cancel` and returning the updated `BookingItem`.
  - Guarded `apiRequest()` in `frontend/src/api/client.ts` against falsy `fetch` responses (`if (!response)`) so mock/network anomalies normalize cleanly into `ApiError(0, 'NETWORK_ERROR', ...)`.
- **"My Bookings" UI (`frontend/src/components/BookingCard.tsx`, `frontend/src/pages/MyBookingsPage.tsx`, `frontend/src/App.tsx`):**
  - `BookingCard.tsx`: displays event name, `eventCode`, `venue`, formatted `startsAt`, `ticketsCount`, formatted `totalPrice`, formatted `bookedAt`, booking reference ID, and `CONFIRMED` / `CANCELLED` status badge. Renders `"Cancel Booking"` ONLY when `status === 'CONFIRMED'` and `startsAt > now`; otherwise displays `"Already Cancelled"` or `"Event Started — Cannot Cancel"`.
  - `MyBookingsPage.tsx`: loads user bookings on mount, manages per-booking cancellation loading (`cancellingId`) and per-booking error state (`bookingErrors`), updates booking status to `CANCELLED` in state upon success, displays a confirmation banner, and provides loading, empty (with link to `/events`), and error/retry states.
  - Wired `/bookings` inside `<ProtectedRoute />` in `App.tsx` to `MyBookingsPage`, and updated `PlaceholderPages.tsx` to retain only `AdminPlaceholderPage` for Phase 11.
- **Tests (`frontend/src/tests/my.bookings.test.tsx`, `frontend/src/tests/auth.navigation.test.tsx`):**
  - Added 5 comprehensive tests in `my.bookings.test.tsx` covering booking rendering, cancel eligibility (upcoming `CONFIRMED` vs started vs `CANCELLED`), cancellation loading/success/state transition, failed cancellation error preservation, empty/error states, and `fetchMyBookings` normalization.
  - Updated `auth.navigation.test.tsx`'s `401` test `fetch` mock from `.mockResolvedValueOnce` to `.mockImplementation` because `MyBookingsPage` now triggers `GET /api/bookings/me` on `/bookings` mount.

---

## 2. Files Created or Modified

### Created
- `frontend/src/components/BookingCard.tsx`
- `frontend/src/pages/MyBookingsPage.tsx`
- `frontend/src/tests/my.bookings.test.tsx`
- `docs/phase-reports/phase-10-report.md`

### Modified
- `frontend/src/types/booking.types.ts` — added optional `availableSeats?: number` on `BookingEventSummary`
- `frontend/src/api/bookings.api.ts` — added `fetchMyBookings()` and `cancelBooking()`
- `frontend/src/api/client.ts` — added null-response guard before body parsing
- `frontend/src/App.tsx` — wired `/bookings` to `MyBookingsPage`
- `frontend/src/pages/PlaceholderPages.tsx` — removed `MyBookingsPlaceholderPage` (keeping `AdminPlaceholderPage` for Phase 11)
- `frontend/src/tests/auth.navigation.test.tsx` — updated `401` `fetch` mock to handle mount + direct `apiRequest` call

---

## 3. Verification Commands & Outputs

- `npm --prefix frontend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
- `npm --prefix frontend run build` (`vite build`) → **Passed** (`58` modules transformed; generated `dist/` bundle).
- `npm --prefix frontend test` (`vitest run`) → **Passed**: `6` test files, `27/27` tests passed (`App.test.tsx`: 1, `auth.forms.test.tsx`: 6, `auth.navigation.test.tsx`: 5, `events.dashboard.test.tsx`: 6, `booking.flow.test.tsx`: 4, `my.bookings.test.tsx`: 5).
- `npm --prefix frontend run test:coverage` → **Passed**: `27/27` tests passed; `91.56%` total statement coverage (`bookings.api.ts` `100%`, `BookingCard.tsx` `97.82%`, `MyBookingsPage.tsx` `96.62%`).

---

## 4. Key Decisions & Edge Cases

1. **Strict Cancellation Eligibility Guard:**  
   `BookingCard` requires both `booking.status === 'CONFIRMED'` and a valid `event.startsAt` strictly in the future (`startsAtMs > now.getTime()`). Missing start times, started events, and already-cancelled bookings never render an active Cancel button.
2. **Per-Booking Loading & Error Isolation:**  
   Cancelling one booking disables only that card's Cancel button (`cancellingId === booking.id`) and records errors keyed by `bookingId` (`bookingErrors[booking.id]`), so a failed cancellation on one row does not block or obscure other bookings.
3. **Response Normalization:**  
   `fetchMyBookings` safely handles `{ bookings: [...] }` as well as raw `BookingItem[]` payloads, and `handleCancelBooking` merges `updated.event ?? item.event` so event summary metadata is never lost if a partial booking object is returned.

---

## 5. Readiness Checklist for Phase 11

- [x] `fetchMyBookings` and `cancelBooking` implemented and tested
- [x] Protected `/bookings` route wired to `MyBookingsPage` and `BookingCard`
- [x] Cancel button restricted to `CONFIRMED` upcoming bookings with clear feedback and status updates
- [x] `typecheck`, `build`, `test`, and `test:coverage` pass with zero errors
- [x] `docs/phase-reports/phase-10-report.md` created and complete
- [ ] Ready for Phase 11: Admin Event & Seat Management Console

