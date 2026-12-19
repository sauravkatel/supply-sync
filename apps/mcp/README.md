# SupplySync MCP server

Gives an MCP client such as Claude Desktop live access to SupplySync through the API. It signs in as one account, so that account's role decides what it can read.

Read tools: `whoami`, `list_products`, `get_stock`, `list_low_stock`, `get_pending_orders`, `list_orders`, `get_order`, `query_movements`, `get_top_moving_products`, `get_shortfalls`, `get_dashboard`, `get_admin_overview` (Admin), `list_users` (Admin, Manager).

Draft tool: `draft_reorder_request` creates a Pending request and nothing else. It returns the existing order if the product already has an open one.

Write tools: `approve_order`, `reject_order`, `mark_order_ordered`, `receive_order`, `cancel_order` and `record_stock_movement`. They change data, so they are off unless `SUPPLY_SYNC_ALLOW_WRITES=1` is set. The API still enforces roles, so a Staff account cannot approve.

Products can be given by name, SKU or id.

## Run

Start the API, then add this to the Claude Desktop config (`claude_desktop_config.json`) with the real path:

```json
{
  "mcpServers": {
    "supply-sync": {
      "command": "/path/to/supply-sync/apps/mcp/node_modules/.bin/tsx",
      "args": ["/path/to/supply-sync/apps/mcp/src/main.ts"],
      "env": {
        "SUPPLY_SYNC_API_URL": "http://localhost:8000/api/v1",
        "SUPPLY_SYNC_EMAIL": "manager@example.com",
        "SUPPLY_SYNC_PASSWORD": "...",
        "SUPPLY_SYNC_ALLOW_WRITES": "1"
      }
    }
  }
}
```

Leave out `SUPPLY_SYNC_ALLOW_WRITES` for read-only access. Use an Admin account to get every tool.

## Remote (HTTP)

`pnpm --filter mcp start:http` serves `http://localhost:8001/mcp`. Send the user token as `Authorization: Bearer <token>`; add `?writes=1` to enable write tools. Set `MCP_PORT` to change the port.
