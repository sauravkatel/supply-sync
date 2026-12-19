# SupplySync MCP server

The MCP server exposes SupplySync through Streamable HTTP only. It signs into the API using one server-side account, so that account's role decides what it can read.

Read tools: `whoami`, `list_products`, `get_stock`, `list_low_stock`, `get_pending_orders`, `list_orders`, `get_order`, `query_movements`, `get_top_moving_products`, `get_shortfalls`, `get_dashboard`, `get_business_summary`, `get_admin_overview` (Admin).

The MCP server does not call the API's `/ai/chat` or `/ai/summary` routes. `get_business_summary` returns a small, allowlisted set of live inventory facts for the connected AI agent to summarize. List tools return at most 50 items by default, with a maximum of 100.

**Privacy:** MCP responses omit user identities, free-text notes, unit costs, supplier details, internal product IDs and inventory valuation. Order IDs are returned only where needed for order actions. Product names, SKUs, stock levels and order quantities remain visible to the connected AI agent; only connect trusted agents and do not request data that must remain confidential.

Draft tool: `draft_reorder_request` creates a Pending request and nothing else. It returns the existing order if the product already has an open one.

Write tools: `approve_order`, `reject_order`, `mark_order_ordered`, `receive_order`, `cancel_order` and `record_stock_movement`. They change data, so they are off unless `SUPPLY_SYNC_ALLOW_WRITES=1` is set or the HTTP URL includes `?writes=1`. The API still enforces roles, so a Staff account cannot approve.

Products can be given by name, SKU or id.

## Run

Start the API, then start the MCP server:

```sh
pnpm --filter mcp start
```

It listens on `MCP_PORT`, then `PORT`, then `8001`, and serves the internal HTTP endpoint at `/mcp`. For local testing, use `http://localhost:8001/mcp`.

Configure these environment variables on the MCP server:

- `SUPPLY_SYNC_API_URL` (defaults to `http://localhost:8000/api/v1`)
- `SUPPLY_SYNC_EMAIL`
- `SUPPLY_SYNC_PASSWORD`
- `SUPPLY_SYNC_MCP_TOKEN` (a separate random token of at least 32 bytes; generate with `openssl rand -hex 32`)
- `SUPPLY_SYNC_ALLOW_WRITES=1` (optional; enables write tools)

Never use or expose a SupplySync API bearer token as the MCP token. The API login credentials and bearer token stay on the MCP server.

## HTTPS deployment

Vercel handles public HTTPS. Configure Vercel routing to forward `https://<your-domain>/mcp` to this server's internal HTTP `/mcp` endpoint; this repository does not include that deployment-specific route. Give MCP clients the public HTTPS URL and the separate `SUPPLY_SYNC_MCP_TOKEN`; do not expose the internal listener directly. Set `NEXT_PUBLIC_MCP_URL` to the public HTTPS URL for the in-app connection dialog.
