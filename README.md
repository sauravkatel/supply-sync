# SupplySync

AI-powered inventory automation MVP.

## Contracts

Frontend and backend teams should start with the shared API contract at
[`packages/api-contract/README.md`](./packages/api-contract/README.md).
The machine-readable specification is [`openapi.json`](./packages/api-contract/openapi.json),
and shared TypeScript request/response types are exported by `@repo/api-contract`.

## Database

The API connects to PostgreSQL using `pg`. For local development, copy
`.env.example` to `.env`, then start the database and API:

```sh
docker compose up -d postgres
pnpm --filter api dev
```

The Compose service creates the `supply_sync` database and initializes the
`public.users`, `public.products`, `public.stock_movements`, `public.orders`,
and `public.delivery_shortfalls` tables on its first start. The local connection
string is kept in the ignored repository-root `.env` file.

To create the first local Admin, set `INITIAL_ADMIN_EMAIL` and
`INITIAL_ADMIN_PASSWORD` in `.env` before starting the API. You can optionally
set `INITIAL_ADMIN_NAME`; otherwise, the email prefix is used. On startup, the
API creates this account only if `public.users` is empty. Remove the bootstrap
credentials from `.env` after the account has been created.

If the database volume already existed, apply the updated initializer once with:

```sh
docker compose exec -T postgres psql -U supply_sync -d supply_sync < database/init.sql
```
