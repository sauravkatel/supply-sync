# SupplySync API contract

This package is the implementation-neutral contract for the SupplySync MVP.
Both the Next.js frontend and FastAPI backend should use it during development.

## Rules

- API base: `http://localhost:8000/api/v1`
- Send JSON with `Content-Type: application/json`.
- Authentication: `Authorization: Bearer <access_token>`.
- Success responses use the shapes in `openapi.json` and `src/index.ts`.
- Paginated list responses use `items`, `total`, `page`, and `page_size`.
- IDs are strings (UUIDs), timestamps are ISO 8601 strings, and money values are numbers.
- Quantity values are integers.
- Backend-enforced roles: `Admin`, `Manager`, `Warehouse Staff`.
- A `403` means the authenticated role cannot perform the operation.
- Sign in with `POST /auth/signin` (or the backward-compatible `POST /auth/login`).
- User directory routes are `GET /users`, `GET /users/{user_id}`, and `POST /users`.
  Listing and creating users are available to Admins and Managers; a Manager
  cannot assign the Admin role. Authenticated users may read their own profile.
  New-user passwords are write-only and stored as bcrypt hashes.
- Admin routes include `GET /admin/overview`, filtered/paginated
  `GET /admin/users`, and `PATCH /admin/users/{user_id}`. These read and update
  persisted PostgreSQL data; admins can change user identity, role, password,
  and active status. The last active Admin cannot be demoted or deactivated.

## Parallel workflow

Frontend mocks and screens can implement the exported request and response types.
Backend routes can implement the matching OpenAPI operations and Pydantic models.
Do not change a field or endpoint here without updating both sides and regenerating/validating the contract.
