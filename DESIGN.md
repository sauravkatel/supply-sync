# SupplySync design

Tagline: *Your inventory, on autopilot.*

AI-assisted inventory automation for small product businesses. The core loop:

stock movement → low-stock detection → automatic reorder request → manager approval → goods receiving → shortfall detection

Stock is never edited by hand. It is the sum of movements, so every number has a history.

## Principles

1. Stock is derived. Current stock = IN − OUT + ADJUSTMENT. Receiving a delivery creates an IN movement.
2. One open order per product. A second automatic request is not raised while an order is Pending, Approved or Ordered.
3. Automation proposes, a person decides. Auto requests are marked and wait for a manager.
4. Short deliveries are never lost. Receiving less than ordered marks the order Partially Received and shows a shortfall.
5. AI reads live data only. The assistant and the briefing answer from queries, never from memory.
6. Minimal code and words. No speculative options, no dead code.

## Product

| Item | Value |
|---|---|
| Name | SupplySync |
| Business name | optional, hidden when unset. An admin sets it in Settings. `NEXT_PUBLIC_COMPANY_NAME` (web, build time) and `COMPANY_NAME` (API) are the fallback when none is saved |
| Currency | Rs (`money()` in `apps/web/lib/fmt.ts`) |
| Users | admin, manager, warehouse staff |

Business name: stored by the API (`GET /settings`, admin `PATCH /admin/settings`) and read by the AI prompts. The mock keeps it in localStorage.

## Roles

| Capability | Admin | Manager | Warehouse Staff |
|---|---|---|---|
| Record stock movements | ✓ | ✓ | ✓ |
| Create orders, receive goods | ✓ | ✓ | ✓ |
| Manage products | ✓ | ✓ | |
| Approve or reject orders | ✓ | ✓ | |
| Suppliers, Customers, Analytics, Audit log pages | ✓ | ✓ | |
| User administration (add, change role, remove), company name, demo reset | ✓ | | |
| See the members list | ✓ | ✓ | |

Sidebar items marked `mgr` in `components/screen.tsx` are hidden from staff.

## Architecture

```
apps/web        Next.js 16, React 19, Tailwind 4, shadcn/ui on Radix, Recharts, Phosphor icons
apps/api        Node HTTP server, Postgres (pg), bcrypt, Bearer-token sessions
apps/mcp        MCP server (stdio), 20 tools over the API
packages/api-contract   shared types, OpenAPI spec, COMPANY_NAME
packages/ui, eslint-config, typescript-config
```

- The web app talks to the API through `lib/api.ts`. With no `NEXT_PUBLIC_API_URL` it runs on an in-browser mock (`lib/mock.ts`) so the UI works with no backend.
- The API calls Gemini (`GEMINI_API_KEY`, optional `GEMINI_MODEL`, default `gemini-2.5-flash`) with function calling for chat and for the briefing. Without a key it returns 503 `ai_not_configured`.
- The MCP server exposes read tools by default. Write tools (approve, reject, ordered, receive, cancel, record movement) need `SUPPLY_SYNC_ALLOW_WRITES=1`. `draft_reorder_request` only drafts.

## Data model

| Entity | Fields |
|---|---|
| User | id, name, email, role, password hash |
| Product | id, name, sku, unit, minimum_stock, target_stock, supplier_name, unit_cost, current_stock (derived) |
| StockMovement | id, product, movement_type (IN, OUT, ADJUSTMENT), quantity, user, note, timestamp |
| Order | id, product, quantity, received_quantity, unit_cost, supplier_name, status, is_automatic, created_by, approved_by, rejection_note, created_at |

Order status: `Pending → Approved → Ordered → Received | Partially Received`, plus `Rejected` and `Cancelled`.

Rules:

- Automatic request: after an OUT movement, if stock ≤ minimum and no open order exists, create a Pending order for `target_stock − current_stock`.
- Quantity is a nonzero integer up to 1,000,000. IN and OUT must be positive.
- Passwords are 12 to 128 characters.
- Shortfall = ordered − received on a partially received order.

## API

Base path `/api/v1`. Errors are `{ code, message, details? }`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/signin`, `/auth/login`, `/auth/logout`, `GET /auth/me` |
| Users | `GET, POST /users`, `GET /users/{id}` |
| Products | `GET, POST /products`, `GET, PATCH /products/{id}` |
| Movements | `GET, POST /stock-movements` |
| Orders | `GET, POST /orders`, `GET /orders/{id}`, `POST /orders/{id}/approve, reject, ordered, receive, cancel` |
| Dashboard | `GET /dashboard` |
| AI | `POST /ai/chat`, `GET /ai/summary` |
| Admin | `GET /admin/overview, /admin/users`, `PATCH /admin/users/{id}`, `PATCH /admin/settings`, `POST /admin/reset` (off in production) |
| Settings | `GET /settings` (public: company name) |
| System | `GET /health` |

## Visual language

### App (dark and light, neutral)

- Font: Geist (`--font-sans`).
- Tokens in `app/globals.css`: `--background`, `--foreground`, `--card`, `--primary`, `--muted`, `--muted-foreground`, `--border`, `--destructive`, `--ring`, `--chart-1..5`, `--sidebar-*`. Radius `0.625rem`.
- Light is white with near-black ink. Dark is `oklch(0.145 0 0)` with a hairline `oklch(1 0 0 / 10%)` border.
- Alerts are the only strong color: red text for low stock and shortfalls.
- Cards are flat (`shadow-none`) with a 1px border. Numbers use `tabular-nums`.

### Ember light theme (warm)

Third theme, class `ember-light`.

| Token | Value |
|---|---|
| background | `#f8f4ee` |
| card | `#ffffff` |
| foreground / primary | `#1a0e08` |
| muted | `#f3eee7`, text `#7a6558` |
| accent | `#efe4d6` |
| destructive | `#d9342b` |
| ring | `#c2410c` |
| sidebar primary | `#ff5b14` |
| chart | `#e8550f`, `#f2a46b`, `#7a2306`, `#d98a4e`, `#d9342b` |

Theme picker in the user menu: Light, Dark, Ember light, System. Choice is stored and applied before first paint to avoid a flash.

### Landing page (`app/landing.css`, scoped `.sp`)

| Token | Value |
|---|---|
| ink | `#1a0e08` |
| orange / hot | `#ff5b14` / `#ff7a2e` |
| rust | `#7a2306` |
| peach | `#ffc9a3` |
| paper | `#f8f4ee`, sunk `#f3eee7` |
| focus | `#c2410c` |
| text-2 | ink at 66% |

- Font: Google Sans Flex (`--font-ember`) with a mono accent for captions. Body 17px, tracking −0.01em, headings −0.035em.
- Content width 1040px, wide 1200px, gutter 24px.
- Cards: 1px ring plus a soft warm shadow, radius 16px. Buttons: 48px high, radius 13px.
- Motion: ease `cubic-bezier(0.2, 0.8, 0.2, 1)`, 126ms in, 180ms out, 810ms enter with a 63ms stagger, 28px rise. Screen tabs slide. Respect reduced motion.
- A subtle grain overlay. Focus ring is a 2px solid `--focus`.

## Components

Wrappers live in `components/ds` over shadcn primitives in `components/ui`.

| Component | Use |
|---|---|
| `Button` | variants primary, secondary, danger, ghost; sizes md, sm |
| `Card` | optional title, description, action; `flush` for tables |
| `StatStrip` | one card, four stats, red value when `alert` |
| `DataTable` | sortable columns, optional search, skeleton loading, empty text, numeric right-aligned |
| `Badge` | tones ok, warn, bad, info, neutral |
| `Notice` | status or alert message |
| `Input`, `Select` | labelled, muted fill with inset ring, 40px high |
| `Screen` | app shell: sidebar, header with title and subtitle, notification bell, user menu |
| `MovementChart` | area chart, stock in and out per day |
| `LoadError` | retry surface for failed loads |

Badge meaning: IN is ok, OUT is warn, ADJUSTMENT is info, anything wrong is bad.

## App shell

- Sidebar: logo, product name, business name beneath it, nine items, user menu at the bottom.
- Items: Dashboard, Products, Suppliers, Customers, Analytics, Stock movements, Orders, AI assistant, Audit log.
- Header: page title, one-line subtitle, "New order" action.
- Notification bell, rank order: shortfall, low stock, order needing approval (managers only).
- Greeting by time of day on the dashboard.

## Screens

| Route | Purpose |
|---|---|
| `/` | Landing: hero, six-step flow, feature cards, screen showcase tabs, roles table, FAQ flip cards, footer |
| `/login`, `/signup` | Auth. Login shows the business name |
| `/dashboard` | Stat strip (inventory value, low-stock, pending approvals, shortfalls), movement chart with 7D and 14D, recent movements, business summary with Generate |
| `/products` | Searchable table, add and edit, low-stock filter, CSV export, "draft reorders" for low items without an open order |
| `/movements` | Record form (product, type, quantity, note) and history. Notes when an auto request was created |
| `/orders` | All orders, status badges, approve or reject with note, mark ordered, receive with quantity, short deliveries flagged |
| `/suppliers` | Grouped from products |
| `/customers`, `/analytics` | Sample data: customers, revenue 30 days, top products and customers |
| `/assistant` | Chat over live inventory, new chat button |
| `/audit` | Who changed what, newest first |

States every screen handles: loading skeleton, empty text, inline error with retry.

## AI

- **Assistant** (`POST /ai/chat`): Gemini function calling over query functions (low stock, pending orders, shortfalls, top movers, product stock). Plain text answers lead with the answer, then the numbers.
- **Briefing** (`GET /ai/summary`): short manager summary plus supporting lists (low stock, pending orders, shortfalls, top movers). `source` is `ai` or `fallback` (built from data alone).
- Prompts name the business, give today's date, and forbid inventing figures. Money is in Rs.
- The mock backend returns `source: "fallback"`.

## Copy

- Plain, short, active. No marketing filler inside the app.
- Name the status, not the feeling: "Waiting on a manager", "Received less than ordered".
- Landing speaks in outcomes: "Reorders without chasing".

## Accessibility

- Visible focus ring on every control. Tabs use `role="tablist"` with keyboard arrows.
- Color is never the only signal: alerts also carry text and badges.
- Status regions use `role="status"` or `role="alert"`.
- Touch targets at least 36px in the app, 48px on the landing page.

## Environment

| Variable | Where | Purpose |
|---|---|---|
| `POSTGRES_URL` or `SUPABASE_DB_URL` | api | database |
| `INITIAL_ADMIN_PASSWORD` | api | first admin |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | api | AI |
| `NEXT_PUBLIC_API_URL` | web | real API. Unset means mock |
| `SUPPLY_SYNC_API_URL` | mcp | API base, default `http://localhost:8000/api/v1` |
| `SUPPLY_SYNC_EMAIL`, `SUPPLY_SYNC_PASSWORD` | mcp | account the tools act as |
| `SUPPLY_SYNC_ALLOW_WRITES` | mcp | enable write tools |

## Known gaps

- Customers and Analytics use sample data.
- The brief named FastAPI and SQLite. The build is Node and Postgres.
- Removing a member deactivates the account. The API has no delete.
- In the mock, the three demo accounts cannot be changed or removed.
