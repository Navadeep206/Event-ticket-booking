# Event Ticket Booking System

> Incubyte TDD Kata submission — built phase-by-phase with strict test-driven development, clean modular architecture, and documented AI usage.

## Planned Architecture

Monorepo-style layout separating backend API, frontend web application, prompt logs, and phase documentation:

- **`backend/`** — Node.js + TypeScript + Express + Vitest (PostgreSQL & Prisma ORM planned for Phase 02)
  - `src/config/` — Environment and database configuration
  - `src/middleware/` — Auth, error handling, and validation middleware
  - `src/modules/auth/` — User registration & authentication
  - `src/modules/events/` — Event catalog, creation, and seat/capacity management
  - `src/modules/bookings/` — Ticket booking, concurrency-safe reservation, and cancellation
  - `src/tests/` — Unit and integration test suites
- **`frontend/`** — React + Vite + Tailwind CSS + React Router + Vitest
  - `src/api/` — Typed HTTP client helpers
  - `src/components/` — Reusable UI components
  - `src/context/` — Application state & authentication context
  - `src/pages/` — Route-level views
  - `src/tests/` — Component and UI tests
- **`prompts/`** — Raw, unedited AI session logs, exports, and share links
- **`docs/phase-reports/`** — Phase-by-phase engineering reports and verification logs

## Setup & Running Locally

_To be completed in later phases once database, environment variables, and full backend/frontend workflows are wired up._

### Prerequisites

- Node.js (v20+ recommended; verified on Node v26.8.2)
- npm

## Screenshots

_To be added after UI implementation in later phases._

## Test Report

_To be updated with full unit, integration, and coverage results in later phases._

## My AI Usage

_To be completed with full reflection, workflow notes, and links to raw prompt logs in `prompts/`._

