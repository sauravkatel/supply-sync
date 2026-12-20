# SupplySync

AI-powered inventory automation MVP.

## Contracts

Frontend and backend teams should start with the shared API contract at
[`packages/api-contract/README.md`](./packages/api-contract/README.md).
The machine-readable specification is [`openapi.json`](./packages/api-contract/openapi.json),
and shared TypeScript request/response types are exported by `@repo/api-contract`.

## Database

The API connects to PostgreSQL using `pg`, so it can use either a Supabase
project database or the local Docker database. To connect to Supabase, copy
`.env.example` to `.env`, set `SUPABASE_DB_URL` to the database connection
string from your Supabase project's **Connect** dialog, and run
`database/init.sql` in the Supabase SQL Editor to create the required tables.
For Vercel serverless functions, choose **Shared pooler, Transaction mode** in
the Connect dialog. Persistent backends can use the direct connection or
**Session pooler**; Supabase's direct endpoint requires IPv6 unless the project
has the IPv4 add-on. `SUPABASE_DB_URL` takes precedence over `POSTGRES_URL`.

For local development, leave `SUPABASE_DB_URL` empty and start the local
database and API:

```sh
docker compose up -d postgres
pnpm --filter api dev
```

The Compose service creates the `supply_sync` database and initializes the
`public.users`, `public.products`, `public.stock_movements`, `public.orders`,
`public.delivery_shortfalls`, and `public.audit_log` tables on its first start. The local
`POSTGRES_URL` is kept in the ignored repository-root `.env` file.

To create the first local Admin, set `INITIAL_ADMIN_EMAIL` and
`INITIAL_ADMIN_PASSWORD` in `.env` before starting the API. You can optionally
set `INITIAL_ADMIN_NAME`; otherwise, the email prefix is used. On startup, the
API creates this account only if `public.users` is empty. Remove the bootstrap
credentials from `.env` after the account has been created.

If the database volume already existed, apply the updated initializer once with:

```sh
docker compose exec -T postgres psql -U supply_sync -d supply_sync < database/init.sql
```

## Dashboard and administration API

The authenticated `GET /api/v1/dashboard` endpoint returns current low-stock,
pending-approval, delivery-shortfall, and inventory-value metrics, the eight
most recent stock movements, and daily IN/OUT totals for the last 14 days.
The API allows browser requests from any origin. Because the wildcard origin
does not support credentialed browser requests, authenticate with bearer
tokens rather than cross-origin cookies.

The web client uses `http://localhost:8000/api/v1` by default, so start the API
and then run `pnpm --filter web dev` to use database-backed login and signup.
Set `NEXT_PUBLIC_API_URL` to another API base URL when needed. To use the
built-in mock data instead, set `NEXT_PUBLIC_API_URL` to an empty string.
Next.js development resources allow requests from any hostname. This is a
development-server setting; the API's CORS policy is configured independently.

The public `POST /api/v1/auth/register` endpoint creates a Warehouse Staff
account and returns a bearer token. Public signup cannot assign Manager or Admin
roles. Passwords must contain 12–128 characters.

Successful product, inventory, order, user-administration, and demo-reset
changes are recorded in `public.audit_log`. Admins and Managers can read the
newest-first log at `GET /api/v1/audit`. The table has RLS enabled and grants no
access to Supabase's `anon` or `authenticated` roles; API access is through the
server's authenticated route.

The Admin-only `GET /api/v1/admin/overview` endpoint reports live counts and
inventory value from PostgreSQL. `GET /api/v1/admin/users` lists persisted
accounts and supports `page`, `page_size`, `search`, `role`, and `active`
filters. Admins can update a user's `name`, `email`, `role`, `password`, and
`is_active` fields with `PATCH /api/v1/admin/users/{user_id}`. Password updates
must be at least 12 characters. Deactivating an account blocks its next
authenticated request, and the last active Admin cannot be demoted or
deactivated.

The database initializer adds the `is_active` user column and the audit log.
For an existing Supabase database, run `database/init.sql` again in the SQL
Editor before using the administration or audit endpoints. For an existing
local database, apply it with:

```sh
docker compose exec -T postgres psql -U supply_sync -d supply_sync < database/init.sql
```

Admins can reset the development/demo inventory with
`POST /api/v1/admin/reset`. The reset is disabled when `NODE_ENV=production`.
It replaces products, movements, orders, and delivery shortfalls with 12 demo
products, 60 days of stock history, and representative order/shortfall records;
it also creates or refreshes these demo accounts:

| Role            | Email                       | Password           |
| --------------- | --------------------------- | ------------------ |
| Admin           | `admin@supply-sync.local`   | `DemoAdmin!2026`   |
| Manager         | `manager@supply-sync.local` | `DemoManager!2026` |
| Warehouse Staff | `staff@supply-sync.local`   | `DemoStaff!2026`   |

The reset endpoint requires an authenticated Admin bearer token.

To add the same type of sample data without deleting or replacing existing
records, run the API seed command from the repository root:

```sh
pnpm --filter api seed
```

It uses the `SUPABASE_DB_URL` or `POSTGRES_URL` configured in `.env`, skips
existing seeded records when run again, and is disabled when
`NODE_ENV=production`. It adds one Admin account, `test-001` (email
`test-001@supply-sync.local`, password `TestUser001!2026`), a 12-product
bakery-supply catalogue, 60 days of stock movements, representative purchase
orders and a delivery shortfall. Prices are in Nepalese rupees. The account
and records are for development and testing only.

## AI assistant

`POST /ai/chat` and `GET /ai/summary` call Gemini. Set `GEMINI_API_KEY` in `.env` (optional: `GEMINI_MODEL`, default `gemini-3.1-flash-lite`). Without a key both return 503 `ai_not_configured`.

## Vercel deployment

Deploy the frontend and API as separate Vercel projects from this monorepo.
The MCP server is a personal, local process run separately by each user; do
not deploy it as a shared Vercel endpoint.

| Project | Root Directory | Public path |
| --- | --- | --- |
| Frontend | `apps/web` | `/` |
| API | `apps/api` | `/api/v1/*` |

Use the detected Next.js framework for the frontend and the Other framework
setting for the API project. Deploy the API first, then set the frontend
project's environment variables and redeploy it so its API rewrite is built
with the deployment origin:

- `SUPPLY_SYNC_API_ORIGIN`: API project's deployment origin, such as
  `https://supply-sync-api.vercel.app` (origin only, no path)
- `NEXT_PUBLIC_API_URL=/api/v1`

The frontend proxies API traffic through the same public domain. Set the API
project's `SUPABASE_DB_URL` or `POSTGRES_URL`, `JWT_SECRET`, and any optional
AI or initial-admin variables there. For Supabase, use the shared pooler
transaction-mode connection string for Vercel's serverless functions.

Each user configures their personal MCP process with `SUPPLY_SYNC_API_URL`
pointing to the public frontend's `/api/v1` path and their own
`SUPPLY_SYNC_EMAIL` and `SUPPLY_SYNC_PASSWORD`. The MCP server signs in via
`/auth/login`, keeps that user's API token in its local process, and sends it
as a bearer token on API calls. MCP credentials belong only in the user's
local `.env`; do not put them in `NEXT_PUBLIC_` variables or shared Vercel
settings.
