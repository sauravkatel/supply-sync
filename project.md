# Build SupplySync — Hackathon MVP

You are an autonomous senior full-stack engineer. Your task is to **BUILD the application**, not explain how it could be built.


## 1. Product Overview

Build **SupplySync**, an AI-powered inventory automation platform for small and medium-sized product businesses.

Tagline: *Your inventory, on autopilot.*

The main purpose is to automate the inventory replenishment workflow:

Stock movement → Low-stock detection → Automatic reorder request → Manager approval → Goods receiving → Shortfall detection.

This is a hackathon MVP. Prioritize a functional, polished demonstration over production-level complexity.

## 2. Technology Stack

- Frontend: React + Tailwind CSS
- Backend: Python FastAPI
- Database: SQLite (keep setup simple)
- AI: Gemini API with function calling
- MCP: Python MCP SDK

Use a clean, modular architecture. Avoid unnecessary abstractions and overengineering.

## 3. Features to Implement

### A. Authentication & Roles
Implement:
- Login and logout.
- Three predefined roles: Admin, Manager, Warehouse Staff.
- Backend-enforced role permissions.
- Seed three demo accounts.

Permissions:
- Admin: Full access.
- Manager: Manage products, stock, orders and approvals.
- Warehouse Staff: Record stock movements, create orders and receive goods, but cannot approve orders.

### B. Product Management
Implement:
- Create products.
- List products.
- Edit products.
- View product details.

Product fields:
- Name
- SKU
- Unit
- Minimum stock level
- Target stock level
- Supplier name
- Unit cost
- Calculated current stock

### C. Inventory Management
Implement:
- Stock IN.
- Stock OUT.
- Stock adjustment.
- Movement history.

Each movement must record:
- Product
- Quantity
- Movement type
- User
- Timestamp
- Optional note

Current stock MUST be calculated from stock movements. Never directly edit the current stock field.

### D. Automatic Reordering
This is the primary business automation.

After every stock-out:
1. Calculate current stock.
2. Check whether it is at or below the minimum level.
3. Check whether an open order already exists.
4. If no open order exists, automatically create a pending reorder request.
5. Calculate suggested quantity using:

   Target stock - Current stock

Clearly identify automatically generated orders.

### E. Order Management
Implement:
- View all orders.
- View order details.
- Manually create reorder requests.
- Approve orders.
- Reject orders with an optional note.
- Track order status.

Order statuses:
- Pending
- Approved
- Ordered
- Received
- Partially Received
- Rejected
- Cancelled


### G. Dashboard
Build a clean dashboard with:
- Low-stock product count.
- Pending approval count.
- Delivery shortfalls.
- Total inventory value.
- Recent stock movements.
- One stock movement chart.

### H. AI Assistant
Integrate Gemini function calling.

Build a chat interface that answers questions using actual database information.

Implement these shared backend query functions:
- get_stock(product)
- list_low_stock()
- get_pending_orders()
- query_movements(product, date_range, type)
- get_shortfalls(date_range)

The AI must not generate arbitrary SQL or invent business data.

Example questions:
- Which products are below minimum stock?
- What orders are waiting for approval?
- Which products have the highest stock movement?
- Show recent delivery shortfalls.
- What is the current stock of a particular product?

### I. AI Business Summary
Implement a Generate Summary button.

Generate a concise business briefing containing:
- Low-stock products.
- Pending approvals.
- Recent shortfalls.
- Top-moving products.

Use real database data as the input. Display the supporting data alongside the generated summary.

### J. MCP Server
Implement a separate Nodejs MCP server.

Expose:
- Five inventory query tools listed above.
- draft_reorder_request.

The draft tool must create a pending reorder request, never approve orders or directly modify inventory.

Allow testing through Claude Desktop or another compatible MCP client.


## 5. Development Priorities

Follow this order:

**Phase 1 — Core application**
- Project setup.
- Database schema.
- Authentication and roles.
- Product CRUD.
- Stock movements.
- Low-stock detection.
- Automatic reorder creation.
- Approval/rejection.
- Goods receiving and shortfall detection.


**Phase 2 — AI**
- Shared query layer.
- Gemini function calling.
- AI chat.
- AI summaries.

**Phase 3 — MCP**
- MCP server.
- Query tools.
- Draft reorder tool.
- Connection testing.

**Phase 4 — Final testing**
- Test role permissions.
- Test automatic reorder generation.
- Test duplicate-order prevention.
- Test partial receiving.
- Test AI answers against database records.
- Test the complete demo workflow.

Do not start Phase 3 until the complete core inventory and order workflow works.

## 6. Seed Data

Create realistic demonstration data:
- 12–15 products.
- 60 days of stock movement history.
- Three demo users.
- One product close to its minimum stock level.
- Historical orders.
- At least one historical short delivery.

Provide a simple database reset and reseed command.

## 7. Definition of Done

The application is complete when this scenario works without manual database modifications:

1. Login as Warehouse Staff.
2. Record a sale.
3. Stock falls below the minimum.
4. A reorder request appears automatically.
5. Login as Manager.
6. Approve the reorder.
7. Mark it as ordered.
8. Receive fewer units than ordered.
9. Inventory updates using the actual received quantity.
10. A shortfall is displayed.
11. Dashboard metrics update.
12. AI answers questions using the updated database.
13. Claude can query the same data through MCP.
14. Warehouse Staff cannot approve an order.

## 8. Execution Instructions

- Inspect the existing repository before making changes.
- If the repository is empty, initialize the project.
- If code already exists, preserve and improve it rather than unnecessarily rebuilding everything.
- Implement features directly.
- Install required dependencies.
- Run migrations or database initialization.
- Start frontend and backend.
- Run tests and fix errors.
- Keep the project runnable throughout development.
- Never claim something is implemented unless it actually works.
- Do not stop after generating a plan or scaffolding the project.

**Your objective: Deliver a working, demo-ready SupplySync MVP, not documentation about SupplySync.**