# Phase 03 Report — Auth Service & JWT / Role Guard (TDD)

**Date:** 2026-12-10  
**Phase:** 03 of 13  
**Scope:** Authentication service, password hashing, JWT signing/verification, role-based access guard middleware, and structured HTTP error handling built via strict Red -> Green -> Refactor TDD.

---

## 1. Phase Summary & TDD Progression

### Red Phase (Failing Tests First)
- Installed `jsonwebtoken`, `bcryptjs`, `@types/jsonwebtoken`, and `@types/bcryptjs` in `backend/`.
- Wrote unit test suites before any implementation files existed:
  - `backend/src/tests/unit/auth.service.test.ts` (registration normalization, password hashing, default `USER` role, duplicate email rejection, privilege escalation guard against `role: 'ADMIN'`, input validation, login credential checks)
  - `backend/src/tests/unit/auth.middleware.test.ts` (`requireAuth` missing/malformed/invalid/expired token rejection with injected deterministic clock, `req.user` attachment, `requireAdmin` role enforcement, `errorMiddleware` serialization)
- Ran `npm --prefix backend test` and observed **2 test suites fail** (`Cannot find module '../../middleware/auth.middleware.js'` and `Cannot find module '../../middleware/error.middleware.js'`), while existing `health.test.ts` and `db.test.ts` passed (`7/7`).

### Green Phase (Minimal Implementation)
- Created typed HTTP/domain errors and Express error serializer in `backend/src/middleware/error.middleware.ts`.
- Created auth domain interfaces and Express `Request.user` module augmentation in `backend/src/modules/auth/auth.types.ts`.
- Implemented `BcryptPasswordHasher` (`backend/src/modules/auth/password.ts`), `JwtTokenService` (`backend/src/modules/auth/token.ts`), `PrismaAuthRepository` (`backend/src/modules/auth/auth.repository.ts`), and `AuthService` (`backend/src/modules/auth/auth.service.ts`).
- Implemented `createRequireAuth`, `requireAuth`, and `requireAdmin` in `backend/src/middleware/auth.middleware.ts`.
- Ran `npm --prefix backend test` and observed **4 test files / 24 tests pass**.

### Refactor Phase (Cleanup & Edge-Case Hardening)
- Extracted `AuthService.buildAuthResult()` to remove duplicated token-signing and `SafeUser` mapping between `register` and `login`.
- Differentiated invalid non-`ADMIN` role inputs (`ValidationError`) from `ADMIN` privilege escalation attempts (`ForbiddenError`) during public registration.
- Updated `createRequireAuth` error forwarding so server misconfigurations (such as missing `JWT_SECRET`) propagate to `errorMiddleware` as `500` rather than being masked as `401`.
- Expanded unit tests to cover missing `JWT_SECRET`, cross-secret token rejection, and `PrismaAuthRepository` delegation (`27/27` tests passing).

---

## 2. Files Created or Modified

### Created
- `backend/src/middleware/error.middleware.ts`
- `backend/src/middleware/auth.middleware.ts`
- `backend/src/modules/auth/auth.types.ts`
- `backend/src/modules/auth/password.ts`
- `backend/src/modules/auth/token.ts`
- `backend/src/modules/auth/auth.repository.ts`
- `backend/src/modules/auth/auth.service.ts`
- `backend/src/tests/unit/auth.service.test.ts`
- `backend/src/tests/unit/auth.middleware.test.ts`
- `docs/phase-reports/phase-03-report.md`

### Modified
- `backend/package.json` — added `jsonwebtoken`, `bcryptjs`, `@types/jsonwebtoken`, `@types/bcryptjs`
- `backend/package-lock.json` — updated lockfile

---

## 3. Verification Commands & Outputs

- `npm --prefix backend install jsonwebtoken bcryptjs && npm --prefix backend install -D @types/jsonwebtoken @types/bcryptjs` (outside sandbox for registry access) → **Passed** (`+14` and `+3` packages).
- `npm --prefix backend run typecheck && npm --prefix backend run build` (post-install) → **Passed**.
- **Red Phase:** `npm --prefix backend test` → **Failed as expected**: `2 failed | 2 passed (4)` (`auth.middleware.test.ts` and `auth.service.test.ts` failed on missing implementation modules; `7/7` existing tests passed).
- **Green Phase:** `npm --prefix backend test` → **Passed**: `4 passed (4)` files, `24 passed (24)` tests.
- **Post-Refactor Verification:**
  - `npm --prefix backend run typecheck` (`tsc --noEmit`) → **Passed** (exit `0`).
  - `npm --prefix backend run build` (`tsc -p tsconfig.build.json`) → **Passed** (exit `0`).
  - `npm --prefix backend test` → **Passed**: `4` test files, `27/27` tests passed (`auth.middleware.test.ts`: 10, `auth.service.test.ts`: 10, `db.test.ts`: 4, `health.test.ts`: 3).
  - `npm --prefix backend run test:coverage` → **Passed**: `27/27` tests passed; `auth.middleware.ts` `100%`, `auth.repository.ts` `100%`, `password.ts` `100%`, `auth.service.ts` `95.55%`, `token.ts` `92.4%`, `error.middleware.ts` `84.05%`.

---

## 4. Key Decisions, Edge Cases & Security Notes

1. **No Hardcoded JWT Fallback Secret:**  
   `JwtTokenService.getSecret()` reads `this.explicitSecret ?? process.env.JWT_SECRET` lazily at sign/verify time and throws an explicit configuration error if missing or blank—never falling back to an insecure default string.
2. **Algorithm Pinning & Claim Validation:**  
   JWT signing and verification pin `HS256` (`algorithms: ['HS256']`) and validate that `sub`, `email`, and `role` (`'USER' | 'ADMIN'`) are present and well-typed before attaching `req.user`.
3. **Deterministic Clock Injection:**  
   `JwtTokenService` accepts an optional `now?: () => number` (Unix epoch seconds) used for `iat`/`exp` during signing and `clockTimestamp` during verification, allowing expired-token tests to run instantaneously without timers.
4. **Privilege Escalation Prevention:**  
   Public `AuthService.register` enforces `role: 'USER'`, explicitly throwing `ForbiddenError` if an untyped request attempts to pass `role: 'ADMIN'`.
5. **Safe User Projection:**  
   `AuthService` strips `passwordHash` via `toSafeUser()` before returning `AuthResult`, and returns identical generic `UnauthorizedError('Invalid email or password')` messages for both unknown emails and wrong passwords to avoid account enumeration.

---

## 5. Readiness Checklist for Phase 04

- [x] Auth service (`register`, `login`) implemented via strict Red -> Green -> Refactor TDD
- [x] Password hashing (`bcryptjs`) and JWT utilities (`jsonwebtoken`) isolated behind clean interfaces
- [x] `requireAuth` and `requireAdmin` middleware plus structured `errorMiddleware` implemented and unit tested
- [x] `typecheck`, `build`, `test`, and `test:coverage` pass with zero errors
- [x] `docs/phase-reports/phase-03-report.md` created and complete
- [ ] Ready for Phase 04: Auth HTTP Routes, Validation & Integration Tests

