# CentralLog — MERN Development Progress & Architecture Audit

**Repository:** `Devops-Log/log-aggregation-analysis`  
**Active Branch:** `feature/mern-development` (branched from `main` @ `6b92c51`)  
**Last Updated:** 2026-12-05

---

## 1. Initial Repository Audit (Day 1 Baseline)

### Implemented
- **Backend Core (`backend/`):**
  - Express 5 + TypeScript (`tsx` dev watcher, `tsc` build) targeting Node.js.
  - Mongoose connection (`backend/src/config/db.ts`) with connection lifecycle logging and automated bootstrap seeding (`backend/src/config/seed.ts`).
  - Mongoose models: `User` (`name`, `email`, `password` with `bcryptjs` pre-save hash & `comparePassword`, `role: 'admin' | 'viewer'`) and `Log` (`service`, `level`, `message`, `metadata`, `timestamp` with compound indexes).
  - Basic controllers & routes: `authController.ts` (`register`, `login`), `logController.ts` (`createLog`, `getLogs`, `getMetrics`, `seedLogs`), and `/health` endpoint.
- **Frontend Core (`frontend/`):**
  - React 19 + Vite 8 + TypeScript + Tailwind CSS v4 (class-based `dark:` mode via `@custom-variant dark`).
  - `ThemeContext` + `ThemeToggle` with `localStorage` persistence.
  - Basic `AuthContext` (`localStorage` token + user state), `Navbar`, `LoginPage` (with Quick Demo Fill), and `DashboardPage` (KPI cards, Recharts AreaChart & BarChart, paginated Log Stream Explorer, metadata JSON drawer, and demo log seeding).
- **DevOps / Containerization (Protected — Do Not Modify):**
  - `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, and `frontend/nginx.conf` (`/api/` reverse proxy to `centrallog-backend:5000`, frontend exposed on `5173:80`).

### Partial
- **Environment & Configuration:** `dotenv.config()` is invoked directly in `server.ts` and `seed.ts` without schema validation; `JWT_SECRET` falls back to a hardcoded string in `authController.ts`.
- **Auth & Validation:** Inline Zod schemas exist in controllers, but password minimum is 6 chars, `register` accepts arbitrary `role` in request body, and error formats are inconsistent (`{ error, details }`).
- **Frontend Networking & Auth:** `frontend/src/config.ts` exports `API_BASE_URL` using `VITE_API_BASE_URL`, but pages call raw `fetch()` with no centralized API client, no JWT Authorization header injection, no 401 session invalidation, and no boot-time `/auth/me` verification.
- **Navigation & Layout:** `react-router-dom` is installed in `frontend/package.json`, but `App.tsx` switches between `LoginPage` and `DashboardPage` using `isAuthenticated` without routes or a multi-page observability shell.

### Missing
- **Backend:**
  - `src/config/env.ts` (fail-fast Zod environment validation)
  - `src/utils/AppError.ts` & `src/middleware/errorHandler.ts` (centralized JSON error responses `{ success: false, message, errors? }`)
  - `src/middleware/validate.ts` & `src/validators/authValidator.ts`
  - `src/middleware/auth.ts` (`protect` Bearer JWT middleware) & `src/middleware/rbac.ts` (`authorize(...roles)`)
  - `GET /api/v1/auth/me` and `PATCH /api/v1/auth/profile`
  - Automated backend auth & RBAC integration tests (`backend/tests/auth.test.ts`)
- **Frontend:**
  - `src/api/client.ts` & `src/types/auth.ts`
  - `src/context/ToastContext.tsx` & reusable `src/components/ui/` primitives (`Skeleton`, `EmptyState`, `ErrorState`, `Modal`)
  - `ProtectedRoute` & `AdminRoute` route guards
  - Responsive `DashboardLayout` (`Sidebar`, `Header`) with mobile drawer & user dropdown
  - `RegisterPage`, `NotFoundPage`, and React Router v6 wiring in `App.tsx`

### Broken / Security Risks Identified
1. **Insecure JWT Fallback:** `authController.ts` falls back to a hardcoded JWT secret if `JWT_SECRET` is absent.
2. **Privilege Escalation Risk in `/register`:** `registerSchema` allows clients to pass `role: 'admin'` on self-registration.
3. **No Centralized 404 / Error Handling:** Unhandled routes return Express default HTML 404s; Mongoose/JWT/Zod errors are not normalized.
4. **TypeScript / Package Notes:** `frontend/package.json` includes `@types/react-router-dom` v5 alongside `react-router-dom` v7 (currently compiles cleanly, monitor during routing work).

---

## 2. 5-Day MERN Roadmap

- **Day 1 (Current):** Backend architecture hardening (Zod env, `AppError`, centralized error handler, request validation, JWT `protect` + RBAC `authorize`, `/auth/me` & `/auth/profile`), frontend typed API client, `ToastContext` + UI primitives, `AuthContext` session verification + route guards, responsive `DashboardLayout` (`Sidebar`, `Header`), `LoginPage` + `RegisterPage`, React Router + 404, and backend auth/RBAC integration tests.
- **Day 2:** Log ingestion & explorer hardening (protected log routes, advanced filtering by time range/regex/traceId, Log Explorer dedicated page, live auto-refresh/tailing, CSV/JSON export, log detail drawer).
- **Day 3:** Applications / Services inventory & health metrics, Alert Rules engine (threshold & keyword alerts, alert history, acknowledgment workflow).
- **Day 4:** Scheduled & on-demand Reports, Admin console (user management, role updates, system settings, API key/ingest token management), Profile management page.
- **Day 5:** End-to-end verification, performance tuning (MongoDB aggregation pipelines, frontend code splitting), accessibility/responsive polish, and final documentation.

---

## 3. Day 1 Execution Log

_In progress on `feature/mern-development`._
