# SupplySync MCP server

Read tools: `whoami`, `list_products`, `get_stock`, `list_low_stock`, `get_pending_orders`, `list_orders`, `get_order`, `query_movements`, `get_top_moving_products`, `get_shortfalls`, `get_dashboard`, `get_business_summary`, `get_admin_overview` (Admin).

The MCP server does not call the API's `/ai/chat` or `/ai/summary` routes. `get_business_summary` returns a small, allowlisted set of live inventory facts for the connected AI agent to summarize. List tools return at most 50 items by default, with a maximum of 100.

**Privacy:** MCP responses omit user identities, free-text notes, unit costs, supplier details, internal product IDs and inventory valuation. Order IDs are returned only where needed for order actions. Product names, SKUs, stock levels and order quantities remain visible to the connected AI agent; only connect trusted agents and do not request data that must remain confidential.

Draft tool: `draft_reorder_request` creates a Pending request and nothing else. It returns the existing order if the product already has an open one.

Write tools: `approve_order`, `reject_order`, `mark_order_ordered`, `receive_order`, `cancel_order` and `record_stock_movement`. They change data, so they are off unless `SUPPLY_SYNC_ALLOW_WRITES=1` is set or the HTTP URL includes `?writes=1`. The API still enforces roles, so a Staff account cannot approve.

Products can be given by name, SKU or id.

## Run

Run a separate local MCP process for each user. Add that user's credentials to
the repository-root `.env` file:

```env
SUPPLY_SYNC_API_URL=https://your-app-domain.vercel.app/api/v1
SUPPLY_SYNC_EMAIL=you@example.com
SUPPLY_SYNC_PASSWORD=your-password
```

The MCP server loads the root `.env`, calls the API's `/auth/login`, and keeps
the returned bearer token in its own process. It sends that token with every
API request and logs in again if the API rejects an expired token. The
password stays in the user's local `.env`, is sent only to the API's login
route, and is never sent to MCP clients or included in tool requests. Do not
share one MCP process between users.

Start the personal MCP server:

```sh
pnpm --filter mcp start
```

It listens on `127.0.0.1` at `MCP_PORT`, then `PORT`, then `8001`. Configure
your local MCP client to connect to `http://localhost:8001/mcp`. The MCP
endpoint is not deployed publicly; each user's local process uses their own
SupplySync account.
