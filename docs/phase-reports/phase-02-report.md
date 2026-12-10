# Phase 02 Report — Database Schema, Prisma Config & Connection Layer

**Date:** 2026-12-10  
**Phase:** 02 of 13  
**Scope:** PostgreSQL + Prisma 7 configuration, domain data model schema, initial migration, database singleton client, and schema/config unit tests.

---

## 1. Phase Summary & What Was Built

Implemented the PostgreSQL and Prisma 7 persistence foundation in `backend/` cleanly integrated with the existing ESM + `NodeNext` TypeScript setup:

- **Prisma & PostgreSQL Dependencies:**
  - Installed `@prisma/client` (`^7.10.1`), `pg` (`^8.23.1`), `@prisma/adapter-pg` (`^7.10.1`), `prisma` (`7.10.1`), and `@types/pg` (`^8.23.1`).
  - Explicitly aligned `prisma` CLI to `7.10.1` so CLI, `@prisma/client`, and `@prisma/adapter-pg` share the exact same release version.
- **Environment & Prisma 7 Configuration:**
  - Created `backend/.env.example` with `PORT`, `DATABASE_URL`, and `JWT_SECRET` placeholders.
  - Created local `backend/.env` (verified gitignored) pointing `DATABASE_URL` to `postgresql://postgres:postgres@localhost:5432/event_ticket_booking?schema=public`.
  - Created `backend/prisma.config.ts` using `defineConfig` and `env('DATABASE_URL')` from `prisma/config` with `dotenv/config`.
- **PostgreSQL Schema (`backend/prisma/schema.prisma`) & Initial Migration:**
  - Configured `prisma-client` generator outputting ESM TypeScript with `.js` import extensions to `backend/src/generated/prisma` (ignored by Git via `.gitignore` and excluded from Vitest coverage metrics).
  - Defined `Role` enum (`USER`, `ADMIN`) and `BookingStatus` enum (`CONFIRMED`, `CANCELLED`).
  - Defined `User` (`users`), `Event` (`events`), and `Booking` (`bookings`) models with unique `email` and `eventCode`, `DECIMAL(10,2)` for `ticketPrice` and `totalPrice`, `availableSeats`, `startsAt`, `ticketsCount`, `bookedAt`, foreign keys (`onDelete: Restrict`), and indexes on `startsAt`, `category`, `userId`, and `eventId`.
  - Created and applied initial migration `20261210150942_init` against local PostgreSQL (`event_ticket_booking` database created and synced).
- **Database Client Module (`backend/src/config/db.ts`):**
  - Implemented `getDatabaseUrl()`, `createPrismaClient()`, `getPrismaClient()` (using `globalThis` singleton caching), lazy-safe `prisma` proxy/singleton export, and `disconnectDb()` helper backed by `PrismaPg`.
- **Verification Unit Tests (`backend/src/tests/unit/db.test.ts`):**
  - Added 4 non-network unit tests verifying `Role` and `BookingStatus` enum values, `User`/`Event`/`Booking` model names and scalar fields, `getDatabaseUrl()` validation, and `createPrismaClient()` / `getPrismaClient()` / `disconnectDb()` lifecycle behavior.

---

## 2. Files Created or Modified

### Created
- `backend/.env.example`
- `backend/.env` *(gitignored local file)*
- `backend/prisma.config.ts`
- `backend/prisma/schema.prisma`
- `backend/prisma/migrations/20261210150942_init/migration.sql`
- `backend/prisma/migrations/migration_lock.toml`
- `backend/src/config/db.ts`
- `backend/src/tests/unit/db.test.ts`
- `backend/src/generated/prisma/` *(gitignored generated Prisma client)*
- `docs/phase-reports/phase-02-report.md`

### Modified
- `.gitignore` — added `backend/src/generated/`
- `backend/package.json` — added Prisma/pg dependencies and `db:validate`, `db:generate`, `db:migrate` scripts
- `backend/package-lock.json` — updated dependency lockfile
- `backend/vitest.config.ts` — excluded `src/generated/**` from coverage reporting

---

## 3. Verification Commands & Outputs

- `npm --prefix backend install @prisma/client pg @prisma/adapter-pg && npm --prefix backend install -D prisma @types/pg` + `npm --prefix backend install -D prisma@7.10.1` → **Passed** (with network enabled; aligned `prisma` CLI to `7.10.1` to match `@prisma/client` and `@prisma/adapter-pg`).
- `pg_isready -h localhost -p 5432` (outside sandbox) → **Passed**: `localhost:5432 - accepting connections`.
- `npm --prefix backend run db:migrate -- --name init` (outside sandbox) → **Passed**: created PostgreSQL database `event_ticket_booking` at `localhost:5432`, applied migration `20261210150942_init`, database in sync with schema.
- `npm --prefix backend run db:validate` (`prisma validate`) → **Passed**: `The schema at prisma/schema.prisma is valid 🚀`.
- `npm --prefix backend run db:generate` (`prisma generate`) → **Passed**: `Generated Prisma Client (7.10.1) to ./src/generated/prisma in 35ms`.
- `npm --prefix backend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
- `npm --prefix backend run build` (`tsc -p tsconfig.build.json`) → **Passed** (exit `0`).
- `npm --prefix backend test` (`vitest run`) → **Passed**: `2` test files (`src/tests/unit/db.test.ts` 4 tests, `src/tests/unit/health.test.ts` 3 tests), `7/7` tests passed.
- `npm --prefix backend run test:coverage` (prior to `db:migrate`, after all code edits) → **Passed**: `2` test files, `7/7` tests passed, `86.53%` total statement coverage (`app.ts`: `100%`, `config/db.ts`: `80.55%`).
- `git status --ignored -s` → verified `backend/.env` and `backend/src/generated/` are ignored while `backend/.env.example`, `backend/prisma.config.ts`, `backend/prisma/`, `backend/src/config/db.ts`, and `backend/src/tests/unit/db.test.ts` are trackable.

---

## 4. Key Decisions, Edge Cases & Environment Notes

1. **Prisma 7 Version Alignment:**  
   Unpinned `npm install -D prisma` initially pulled `8.0.0-rc.42` while `@prisma/client` and `@prisma/adapter-pg` resolved to stable `7.10.1`. Pinning `prisma@7.10.1` eliminated the major/RC mismatch.
2. **Prisma 7 ESM + `NodeNext` Configuration:**  
   Used `prisma.config.ts` (`defineConfig` + `env('DATABASE_URL')`) and the `prisma-client` generator with `moduleFormat = "esm"`, `importFileExtension = "js"`, and `output = "../src/generated/prisma"` so generated imports match TypeScript `NodeNext` resolution cleanly.
3. **Lazy-Safe Singleton Export in `db.ts`:**  
   Exported `prisma` using a `Proxy` fallback when `DATABASE_URL` is unset at import time so importing `db.ts` in unit tests without `.env` does not crash immediately, while still failing loudly with a clear error if database queries are accessed without `DATABASE_URL`.
4. **Migration Execution Outside Sandbox:**  
   The agent sandbox blocks local TCP sockets (`localhost:5432`), so `pg_isready` and `prisma migrate dev` were run with explicit user-approved unsandboxed execution against the local PostgreSQL instance. Unit tests in `src/tests/unit/` remain 100% socket-free.

---

## 5. Readiness Checklist for Phase 03

- [x] `prisma/schema.prisma` defines `Role`, `BookingStatus`, `User`, `Event`, and `Booking` with all required fields, types, and relations
- [x] `prisma.config.ts` and `backend/.env.example` configured
- [x] Initial migration `20261210150942_init` generated and applied to local PostgreSQL (`event_ticket_booking`)
- [x] `backend/src/config/db.ts` exports singleton `prisma` client and `disconnectDb()` helper
- [x] `prisma validate`, `prisma generate`, `typecheck`, `build`, and `npm test` all pass
- [x] `backend/.env` and `backend/src/generated/` verified ignored in `.gitignore`
- [ ] Ready for Phase 03: Authentication & Authorization TDD (password hashing, JWT utilities, register/login, auth middleware)

