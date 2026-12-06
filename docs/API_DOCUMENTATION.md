# CentralLog REST & SSE API Documentation

Base URL (local development): `http://localhost:5000/api/v1`  
Base URL (Docker / Nginx reverse proxy): `/api/v1`

---

## Authentication, Authorization & Security Controls

### 1. User JWT Authentication
Protected operator and admin routes require a Bearer token obtained from `/auth/register` or `/auth/login`:

```http
Authorization: Bearer <jwt_token>
```

> **Note for Server-Sent Events (`GET /logs/stream`):** Browser `EventSource` cannot send custom headers, so `/api/v1/logs/stream` also accepts `?token=<jwt_token>`, which middleware normalizes into an `Authorization: Bearer ...` header before JWT verification.

### 2. Application API Key Authentication (`X-API-Key`)
Log ingestion endpoints require an active application API key (`cl_live_<32hex>`):

```http
X-API-Key: cl_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

- Raw keys are displayed **once** on creation (`POST /applications`) or rotation (`POST /applications/:id/rotate-key`).
- Keys are stored strictly as SHA-256 hashes (`apiKeyHash`) with a non-secret display prefix (`apiKeyPrefix`).

### 3. Rate Limits, CORS & Payload Sanitization
- **Security Headers:** Applied globally via `helmet()` (`x-powered-by` disabled).
- **CORS:** Restricted to comma-separated origins in `CORS_ORIGIN` (`http://localhost:5173` by default), exposing `Content-Disposition` for file downloads.
- **NoSQL Injection Sanitization:** Request `body`, `query`, and `params` are stripped of `$`-prefixed operators, dot-notation keys, and `__proto__`/`constructor`/`prototype` keys before handlers execute.
- **Log Sensitive-Data Redaction:** Sensitive metadata keys (`password`, `passwd`, `secret`, `token`, `authorization`, `cookie`, `apiKey`, `privateKey`, `accessKey`, etc.) and `Bearer ...` / `cl_live_...` strings in messages are masked as `[REDACTED]` before database persistence.
- **Tiered Rate Limits** (disabled automatically when `NODE_ENV=test`):
  - **Authentication (`/api/v1/auth`):** `30` requests per `15 minutes`
  - **Ingestion (`/api/v1/logs/ingest`, `/api/v1/logs/ingest/batch`):** `300` requests per `1 minute`
  - **General API (`/api/v1/*`, excluding `/logs/stream` and `/logs/ingest*`):** `600` requests per `15 minutes`

---

## Standard Error Response Format

```json
{
  "success": false,
  "message": "Human-readable error summary",
  "errors": [
    {
      "field": "email",
      "message": "Invalid email format"
    }
  ]
}
```

Common HTTP status codes:
- `400` Bad Request (Zod validation failure, invalid query filter, or invalid ObjectId)
- `401` Unauthorized (missing/expired JWT or missing/invalid `X-API-Key`)
- `403` Forbidden (insufficient RBAC role or disabled application API key)
- `404` Not Found (resource does not exist)
- `409` Conflict (duplicate email or duplicate application name + environment)
- `429` Too Many Requests (rate limit exceeded)

---

## Health & System Routes

### `GET /api/health`
Returns service uptime and MongoDB connection state (`connected`, `disconnected`, `connecting`, `disconnecting`).

---

## Authentication (`/api/v1/auth`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register a new `viewer` account (role cannot be self-elevated) and return JWT |
| `POST` | `/auth/login` | Public | Authenticate with `email` and `password` (`>= 8` chars) and return JWT |
| `GET` | `/auth/me` | JWT | Return authenticated user profile without password hash |
| `PATCH` | `/auth/profile` | JWT | Update authenticated user `name` or change `password` (requires `currentPassword`) |
| `GET` | `/auth/users` | JWT + `admin` | List registered users without password hashes |

---

## Applications Management (`/api/v1/applications`)

All routes require JWT authentication. Write/rotation/delete actions require `admin`.

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/applications` | JWT | List registered applications (supports `?environment=`, `?isActive=`, `?search=`) |
| `GET` | `/applications/:id` | JWT | Get application details without exposing `apiKeyHash` |
| `POST` | `/applications` | JWT + `admin` | Create application (`name`, `environment`, `description`); returns `{ application, apiKey }` once |
| `PATCH` | `/applications/:id` | JWT + `admin` | Update application metadata or toggle `isActive` |
| `POST` | `/applications/:id/rotate-key` | JWT + `admin` | Issue a new `cl_live_...` key and immediately invalidate the previous hash |
| `DELETE` | `/applications/:id` | JWT + `admin` | Delete an application |

### Example: Register Application
```bash
curl -X POST http://localhost:5000/api/v1/applications \
  -H "Authorization: Bearer <ADMIN_JWT>" \
  -H "Content-Type: application/json" \
  -d '{"name":"payments-api","environment":"production","description":"Core payment service"}'
```

---

## Log Ingestion, Search & Streaming (`/api/v1/logs`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/logs/ingest` | `X-API-Key` | Ingest a single structured log entry |
| `POST` | `/logs/ingest/batch` | `X-API-Key` | Ingest `1` to `500` structured log entries in a single batch (`{ "logs": [...] }`) |
| `GET` | `/logs` | Public / Dashboard | Query logs with pagination, sorting, date range, severity, app, env, and text search |
| `GET` | `/logs/:id` | Public / Dashboard | Fetch full structured log document by ID |
| `GET` | `/logs/stream` | JWT (`Authorization` or `?token=`) | Real-time SSE stream (`X-Accel-Buffering: no`); supports `?applicationId=`, `?level=` |
| `POST` | `/logs/seed` | JWT + `admin` | Generate sample development telemetry (`metadata.isSample: true`) |

### Log Ingestion Payload Schema
```json
{
  "level": "ERROR",
  "message": "Database connection pool exhausted after 5000ms",
  "traceId": "tr-98f12c",
  "environment": "production",
  "service": "payments-api",
  "metadata": {
    "orderId": "ord-1029",
    "latencyMs": 5012
  },
  "timestamp": "2026-12-06T11:30:00.000Z"
}
```
Allowed `level` values: `DEBUG`, `INFO`, `WARN`, `ERROR`, `CRITICAL`.

### Example: Single & Batch Ingestion (`cURL`)
```bash
curl -X POST http://localhost:5000/api/v1/logs/ingest \
  -H "X-API-Key: cl_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -H "Content-Type: application/json" \
  -d '{"level":"ERROR","message":"Payment gateway timeout","traceId":"tr-101","metadata":{"retries":3}}'

curl -X POST http://localhost:5000/api/v1/logs/ingest/batch \
  -H "X-API-Key: cl_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -H "Content-Type: application/json" \
  -d '{"logs":[{"level":"INFO","message":"Order validated"},{"level":"WARN","message":"Slow query detected"}]}'
```

### Query Parameters (`GET /api/v1/logs`)
- `search`: Case-insensitive regex match across `message`, `service`, and `traceId`
- `applicationId`: ObjectId or `ALL`
- `environment`: `production` | `staging` | `development` | `testing` | `ALL`
- `level`: Comma-separated severities (e.g. `ERROR,CRITICAL`) or `ALL`
- `from`, `to`: ISO-8601 date strings
- `sortBy`: `timestamp` | `level` | `service` | `environment`
- `sortOrder`: `desc` (default) | `asc`
- `page`: 1-based page number (default `1`)
- `limit`: Items per page (`1`–`100`, default `20`)

---

## Analytics (`/api/v1/analytics`)

All routes require JWT authentication and accept `?range=1h|24h|7d|30d` (default `24h`) and optional `?applicationId=<objectId>`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/analytics/summary` | Total logs, per-level counts, `sampleLogsCount`, `errorRate`, active/total apps, severity breakdown, and spike summary |
| `GET` | `/analytics/timeseries` | Time-bucketed counts (`total`, `error`, `warn`, `info`, `debug`, `critical`) |
| `GET` | `/analytics/applications` | Per-application error rate, last log timestamp, and computed health status/score |
| `GET` | `/analytics/recent-activity` | Latest telemetry entries scoped by range and optional application (`?limit=`) |

---

## Alerting Engine (`/api/v1/alerts`)

All routes require JWT authentication. Rule mutations require `admin`.

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/alerts/rules` | JWT | List configured alert rules |
| `POST` | `/alerts/rules` | JWT + `admin` | Create threshold alert rule (`severity`, `thresholdCount`, `windowMinutes`, `cooldownMinutes`, optional `applicationId`, `keyword`, `notifyEmail`, `notificationEmail`) |
| `PATCH` | `/alerts/rules/:id` | JWT + `admin` | Update an alert rule |
| `PATCH` | `/alerts/rules/:id/toggle` | JWT + `admin` | Enable or disable an alert rule |
| `DELETE` | `/alerts/rules/:id` | JWT + `admin` | Delete an alert rule |
| `GET` | `/alerts/events` | JWT | Paginated alert incidents (`?status=`, `?severity=`, `?applicationId=`, `?page=`, `?limit=`) plus `openCount` |
| `PATCH` | `/alerts/events/:id/acknowledge` | JWT | Mark an open alert event as `acknowledged` |
| `PATCH` | `/alerts/events/:id/resolve` | JWT | Mark an alert event as `resolved` |

---

## Export & Reporting (`/api/v1/reports`)

All routes require JWT authentication. Supports `?applicationId=`, `?level=`, `?environment=`, `?search=`, `?from=`, `?to=`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/reports/preview` | Return matching log count and severity breakdown without downloading a file |
| `GET` | `/reports/export` | Download matching logs (`?format=csv` or `?format=json`, up to `5000` rows) with formula-safe CSV escaping and `Content-Disposition: attachment` |

---

## Administration & Audit (`/api/v1/admin`)

All routes require JWT authentication **and** `admin` role.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/admin/users` | List all users without password hashes |
| `PATCH` | `/admin/users/:id/role` | Update user role (`admin` or `viewer`); prevents self-demotion and records `AuditLog` entry |
| `DELETE` | `/admin/users/:id` | Delete user account; prevents self-deletion and records `AuditLog` entry |
| `GET` | `/admin/audit-logs` | Paginated administrative audit trail |
