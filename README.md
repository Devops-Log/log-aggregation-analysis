# CentralLog — Distributed Log Aggregation & Observability Platform

Deployment, release, security, backup, and operator procedures are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite_8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Express](https://img.shields.io/badge/Express_5-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)

**CentralLog** is a full-stack log aggregation, real-time monitoring, alerting, and telemetry analytics platform built on the MERN + TypeScript stack. It enables DevOps engineers and developers to register applications with SHA-256 hashed API keys, ingest structured single/batch logs, stream live telemetry over Server-Sent Events (SSE), evaluate threshold alert rules, inspect structured JSON payloads, and export audit-ready reports.

---

## Architecture & Core Capabilities

- **Observability Dashboard (`/` -> `/dashboard`)**: Real MongoDB aggregation KPI cards, time-series log volume area charts, severity distribution, per-application comparison, service health matrix, error spike detection, and a live SSE stream ticker (`1h`, `24h`, `7d`, `30d`).
- **Applications Management (`/applications`)**: Multi-application registration (`cl_live_<32hex>` API keys stored strictly as SHA-256 hashes), one-time raw key modal, key rotation, active/inactive toggle, and copyable cURL ingestion snippets.
- **Log Explorer (`/logs`)**: Server-side filtered, sorted, and paginated search across severity (`DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`), application, environment, date window, trace ID, and message text, with a slide-over detail drawer & JSON metadata inspector.
- **Alerting Engine & Notifications (`/alerts`)**: Configurable threshold rules (`thresholdCount` within `windowMinutes` + `cooldownMinutes`), automatic evaluation on ingestion, Open/Acknowledged/Resolved lifecycle tracking, header notification bell, and optional Nodemailer SMTP dispatch.
- **Export & Reporting (`/reports`)**: Live export preview counts and downloadable formula-safe CSV / JSON reports.
- **Administration & Audit (`/admin`, `/profile`)**: Role-based access control (`admin`, `viewer`), user role management with self-demotion/self-delete guards, persistent `AuditLog` trail, and personal profile/password updates.
- **Security Hardening**: `helmet` security headers, tiered `express-rate-limit` policies, strict `CORS_ORIGIN` validation, recursive NoSQL operator (`$` / `.`) and prototype key stripping, and automatic secret redaction in ingested log messages and metadata.

---

## Project Structure

```text
Log_Aggregation_and_Analysis/
├── backend/
│   ├── src/
│   │   ├── config/          # Env Zod validation, MongoDB connection, idempotent dev seeder
│   │   ├── controllers/     # Auth, Applications, Logs, Analytics, Alerts, Reports, Admin
│   │   ├── middleware/      # JWT auth, RBAC, X-API-Key auth, Helmet/CORS/rate limits, sanitization
│   │   ├── models/          # User, Application, Log, AlertRule, AlertEvent, AuditLog
│   │   ├── routes/          # Versioned /api/v1/* Express 5 routers
│   │   ├── services/        # Analytics aggregations, Alert engine, SSE broadcaster, CSV/JSON export, Audit
│   │   ├── utils/           # API key hashing, AppError, sensitive log payload redactor
│   │   ├── validators/      # Zod request schemas
│   │   └── server.ts        # Express 5 application & lifecycle entry point
│   ├── tests/               # Vitest + Supertest integration & E2E suites
│   ├── .env.example
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Typed fetch wrappers (auth, apps, logs, analytics, alerts, reports, admin)
│   │   ├── components/      # Layout shell, Dashboard charts, Log drawer/table, Alerts & App modals
│   │   ├── context/         # AuthContext, ThemeContext (dark/light), ToastContext
│   │   ├── hooks/           # useLogStream (SSE client with reconnect & pause/resume)
│   │   ├── pages/           # Route-lazy workspace pages + React Testing Library suites
│   │   └── App.tsx
│   ├── .env.example
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docs/
│   ├── API_DOCUMENTATION.md
│   ├── DEPLOYMENT.md
│   └── MERN_DEVELOPMENT_PROGRESS.md
├── https/                   # Optional Caddy HTTPS edge & proxy Nginx config
├── monitoring/              # Prometheus, alerts, Blackbox, Grafana provisioning
├── scripts/                 # Release metadata, Azure deploy, backup, readiness checks
├── terraform/               # Azure VM, VNet, NSG, and cloud-init definitions
├── docker-compose.yml
├── docker-compose.azure.yml
├── docker-compose.https.yml
├── docker-compose.https-app.yml
├── docker-compose.monitoring.yml
├── docker-compose.monitoring-app.yml
├── Jenkinsfile.ci
└── Jenkinsfile.cd
```

---

## Local Development Setup (Windows / macOS / Linux)

### Prerequisites
- **Node.js** 18+ (20+ recommended)
- **npm** 9+
- **MongoDB** 6+ running locally on `mongodb://127.0.0.1:27017` (or a remote MongoDB URI)

### 1. Configure Environment Variables

Copy the example environment contracts:

**PowerShell (Windows):**
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

Edit `backend\.env` and set a strong `JWT_SECRET` (at least 16 characters) and your `MONGO_URI`.

### 2. Install Dependencies & Start Backend (`Port 5000`)

```powershell
cd backend
npm install
npm run db:seed    # Optional: seeds admin account & realistic baseline logs
npm run dev
```

### 3. Install Dependencies & Start Frontend (`Port 5173`)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Docker Compose Deployment

The repository includes multi-stage Docker builds (`backend/Dockerfile`, `frontend/Dockerfile` with Nginx reverse proxy) and `docker-compose.yml`:

1. Create `backend/.env.local` (from `backend/.env.example`, setting `MONGO_URI=mongodb://mongo:27017/centrallog`) and `mongo.env` if required by your local Compose setup.
2. Build and start the full stack:
   ```bash
   docker compose up -d --build
   ```
3. Access the UI at `http://localhost:5173` (Nginx proxies `/api/*` directly to `backend:5000` with SSE buffering disabled).

---

## Environment Variable Reference

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | No | `development` | `development`, `production`, or `test` |
| `PORT` | No | `5000` | Express HTTP port |
| `MONGO_URI` | **Yes** | — | MongoDB connection string |
| `JWT_SECRET` | **Yes** | — | JWT signing secret (minimum 16 characters) |
| `JWT_EXPIRES_IN` | No | `7d` | Token lifetime |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated allowed origins |
| `SMTP_HOST` | No | — | Optional SMTP server host for alert email hooks |
| `SMTP_PORT` | No | `587` | SMTP port (`465` enables TLS) |
| `SMTP_USER` | No | — | SMTP username |
| `SMTP_PASS` | No | — | SMTP password / app key |
| `SMTP_FROM` | No | `SMTP_USER` | Optional sender address override |

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | `http://localhost:5000/api/v1` | REST & SSE base path (`/api/v1` in Docker Nginx) |
| `VITE_API_URL` | No | — | Highest-precedence API base URL override if set |

---

## Demo Walkthrough

1. **Authenticate:** Navigate to `http://localhost:5173/login`. Use **Quick Demo Fill (Admin)** (`admin@centrallog.local` / `password123` when seeded) or register a new `viewer` account on `/register`.
2. **Provision an Application Key:** Go to **Applications** -> **Register Application** (e.g., `orders-service`, `production`). Copy the one-time `cl_live_...` API key from the confirmation modal.
3. **Create an Alert Rule:** Go to **Alerts** -> **Create Rule** (e.g., trigger when `ERROR` count reaches `2` within `15m`, cooldown `30m`).
4. **Ingest Live Logs:** Send a log from any terminal using the copied `X-API-Key` header:
   ```bash
   curl -X POST http://localhost:5000/api/v1/logs/ingest \
     -H "X-API-Key: cl_live_your_key_here" \
     -H "Content-Type: application/json" \
     -d '{"level":"ERROR","message":"Database connection timeout","traceId":"tr-demo-1","metadata":{"retries":3}}'
   ```
5. **Observe Real-Time Telemetry:**
   - Watch **Dashboard** update KPIs, charts, and the live SSE ticker.
   - Check the **Notification Bell** in the header or **Alerts** tab to acknowledge/resolve the triggered incident.
   - Open **Log Explorer** to filter by app/severity/date and inspect JSON metadata in the detail drawer.
   - Open **Reports** to preview matching rows and download CSV or JSON exports.

---

## Verification & Testing

Run builds and automated Vitest suites in both packages:

```powershell
npm --prefix backend run build
npm --prefix backend test

npm --prefix frontend run build
npm --prefix frontend test
```

For full endpoint contracts, see [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md). For implementation history and QA status, see [docs/MERN_DEVELOPMENT_PROGRESS.md](docs/MERN_DEVELOPMENT_PROGRESS.md).
