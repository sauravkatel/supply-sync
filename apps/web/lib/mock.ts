import type {
  AiChatResponse, BusinessSummary, CreateOrderRequest, CreateProductRequest, CreateStockMovementRequest,
  AuditEntry, DashboardMetrics, LoginRequest, LoginResponse, MovementType, Order, OrderStatus, Product,
  ReceiveOrderRequest, ReceiveOrderResponse, RegisterRequest, RejectOrderRequest, Role, Shortfall, StockMovement,
  UpdateProductRequest, User,
} from "@repo/api-contract";

export class ApiFail extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

type P = Omit<Product, "current_stock">;
type DB = { products: P[]; movements: StockMovement[]; orders: Order[]; shortfalls: Shortfall[] };
type Acct = User & { password: string };

const admin: Acct = { id: "u1", name: "Asha Admin", email: "admin@supplysync.demo", role: "Admin", password: "demo1234" };
const manager: Acct = { id: "u2", name: "Mohan Manager", email: "manager@supplysync.demo", role: "Manager", password: "demo1234" };
const staff: Acct = { id: "u3", name: "Sita Staff", email: "staff@supplysync.demo", role: "Warehouse Staff", password: "demo1234" };
export const DEMO_ACCOUNTS = [admin, manager, staff];
const AKEY = "ss-mock-audit";
const audit = (): AuditEntry[] => JSON.parse(localStorage.getItem(AKEY) ?? "[]");
const say = (r: string) => {
  const m = r.match(/^POST \/orders\/[^/]+\/(\w+)$/);
  if (m) return `Order ${m[1]}`;
  if (r === "POST /products") return "Created product";
  if (/^(PUT|PATCH) \/products\//.test(r)) return "Updated product";
  if (r === "POST /stock-movements") return "Recorded stock movement";
  if (r === "POST /orders") return "Created order";
  if (r === "POST /auth/role") return "Changed own position";
  if (r === "POST /users") return "Added member";
  if (r.startsWith("PATCH /admin/users/")) return "Updated member";
  if (r === "PATCH /admin/settings") return "Changed company name";
  if (r === "POST /admin/reset") return "Reset data";
  return r;
};
const UKEY = "ss-mock-users";
const CKEY = "ss-mock-company";
const accounts = (): Acct[] => [...DEMO_ACCOUNTS, ...JSON.parse(localStorage.getItem(UKEY) ?? "[]")];

const OPEN: OrderStatus[] = ["Pending", "Approved", "Ordered"];
const MGR: Role[] = ["Admin", "Manager"];
const DAY = 864e5;
const KEY = "ss-mock-db";
const iso = (t: number) => new Date(t).toISOString();
const uid = () => crypto.randomUUID();
const toUser = (a: Acct): User => ({ id: a.id, name: a.name, email: a.email, role: a.role });

function movement(p: P, type: MovementType, quantity: number, note: string | null, u: User, at: number): StockMovement {
  return {
    id: uid(), product_id: p.id, product_name: p.name, product_sku: p.sku, quantity, movement_type: type,
    user_id: u.id, user_name: u.name, note, timestamp: iso(at),
  };
}

function mkOrder(p: P, quantity: number, auto: boolean, by: string, at = Date.now(), status: OrderStatus = "Pending"): Order {
  return {
    id: uid(), product_id: p.id, product_name: p.name, product_sku: p.sku, quantity, received_quantity: 0,
    unit_cost: p.unit_cost, supplier_name: p.supplier_name, status, is_automatic: auto, created_by: by,
    approved_by: null, rejection_note: null, created_at: iso(at), updated_at: iso(at), ordered_at: null, received_at: null,
  };
}

const stockOf = (db: DB, id: string) =>
  db.movements.reduce((s, m) => (m.product_id !== id ? s : m.movement_type === "OUT" ? s - m.quantity : s + m.quantity), 0);
const withStock = (db: DB, p: P): Product => ({ ...p, current_stock: stockOf(db, p.id) });

function seed(): DB {
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const now = Date.now();
  const defs = [
    ["Wheat flour", "FLR-50", "50kg bag", 30, 120, "Biratnagar Mills", 2400],
    ["Sugar", "SUG-25", "25kg bag", 25, 100, "Koshi Traders", 2900],
    ["Palm oil", "OIL-20", "20L drum", 15, 60, "Everest Oils", 4800],
    ["Salt", "SLT-1", "1kg pack", 100, 400, "Himal Salt", 25],
    ["Packaging film", "PKG-FLM", "roll", 20, 80, "PackWell", 1800],
    ["Cartons (large)", "CTN-L", "pack of 50", 10, 40, "PackWell", 1500],
    ["Baking powder", "BKP-5", "5kg tub", 8, 30, "Koshi Traders", 1900],
    ["Milk powder", "MLK-25", "25kg bag", 6, 24, "Dairy Dhankuta", 14500],
    ["Cocoa powder", "COC-10", "10kg bag", 5, 20, "Himal Foods", 9800],
    ["Vanilla essence", "VAN-1", "1L bottle", 4, 16, "Himal Foods", 3200],
    ["Labels", "LBL-R", "roll", 20, 80, "PackWell", 450],
    ["Pallet wrap", "WRP-S", "roll", 12, 48, "PackWell", 700],
  ] as const;
  const products: P[] = defs.map(([name, sku, unit, min, target, supplier, cost]) => ({
    id: uid(), name, sku, unit, minimum_stock: min, target_stock: target, supplier_name: supplier,
    unit_cost: cost, created_at: iso(now - 90 * DAY), updated_at: iso(now - 90 * DAY),
  }));
  const movements: StockMovement[] = [];
  for (const p of products) {
    let s = p.target_stock;
    movements.push(movement(p, "IN", s, "Opening stock", manager, now - 60 * DAY));
    for (let d = 59; d >= 0; d--) {
      if (rnd() < 0.7) {
        const q = Math.min(s, Math.max(1, Math.round(p.target_stock * (0.02 + rnd() * 0.04))));
        s -= q;
        movements.push(movement(p, "OUT", q, "Sale", staff, now - d * DAY - rnd() * DAY * 0.5));
      }
      if (s < p.minimum_stock * 1.3) {
        const q = p.target_stock - s;
        s += q;
        movements.push(movement(p, "IN", q, "Delivery", staff, now - d * DAY - DAY * 0.6));
      }
    }
    const want = p.sku === "FLR-50" ? p.minimum_stock + 3 : s <= p.minimum_stock ? Math.round((p.minimum_stock + p.target_stock) / 2) : s;
    if (want !== s) movements.push(movement(p, want > s ? "IN" : "OUT", Math.abs(want - s), want > s ? "Delivery" : "Sale", staff, now - 3600e3));
  }
  const pick = (sku: string) => {
    const p = products.find((x) => x.sku === sku);
    if (!p) throw new Error(sku);
    return p;
  };
  const sugar = pick("SUG-25");
  const salt = pick("SLT-1");
  const oil = pick("OIL-20");
  const received: Order = { ...mkOrder(sugar, 75, false, staff.name, now - 20 * DAY, "Received"), approved_by: manager.name, received_quantity: 75, ordered_at: iso(now - 19 * DAY), received_at: iso(now - 16 * DAY) };
  const partial: Order = { ...mkOrder(salt, 300, true, "System", now - 12 * DAY, "Partially Received"), approved_by: manager.name, received_quantity: 240, ordered_at: iso(now - 11 * DAY), received_at: iso(now - 8 * DAY) };
  const rejected: Order = { ...mkOrder(oil, 40, false, staff.name, now - 8 * DAY, "Rejected"), rejection_note: "Enough stock for now" };
  const shortfall: Shortfall = { id: uid(), order_id: partial.id, product_id: salt.id, product_name: salt.name, ordered_quantity: 300, received_quantity: 240, shortfall_quantity: 60, recorded_at: iso(now - 8 * DAY) };
  return { products, movements, orders: [received, partial, rejected], shortfalls: [shortfall] };
}

const load = (): DB => {
  const raw = localStorage.getItem(KEY);
  return raw ? (JSON.parse(raw) as DB) : seed();
};
const save = (db: DB) => localStorage.setItem(KEY, JSON.stringify(db));

function must<T>(v: T | undefined, what: string): T {
  if (v === undefined) throw new ApiFail(404, "not_found", `${what} not found`);
  return v;
}
const page = <T>(items: T[]) => ({ items, total: items.length, page: 1, page_size: items.length });
const newest = <T extends { created_at: string }>(a: T, b: T) => b.created_at.localeCompare(a.created_at);

function checkProduct(db: DB, b: Omit<P, "id" | "created_at" | "updated_at">, self?: string) {
  if (!b.name?.trim() || !b.sku?.trim()) throw new ApiFail(422, "invalid", "Name and SKU are required");
  if (b.minimum_stock < 0 || b.target_stock < b.minimum_stock || b.unit_cost < 0)
    throw new ApiFail(422, "invalid", "Target must be at least the minimum, and values can't be negative");
  if (db.products.some((x) => x.sku === b.sku && x.id !== self)) throw new ApiFail(409, "duplicate_sku", "SKU already exists");
}

const topMovers = (db: DB) => {
  const since = Date.now() - 30 * DAY;
  const sums = new Map<string, number>();
  for (const m of db.movements)
    if (m.movement_type === "OUT" && Date.parse(m.timestamp) >= since) sums.set(m.product_id, (sums.get(m.product_id) ?? 0) + m.quantity);
  return [...sums]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, q]) => ({ product_id: id, product_name: db.products.find((p) => p.id === id)?.name ?? id, movement_quantity: q }));
};
const lowStock = (db: DB) => db.products.map((p) => withStock(db, p)).filter((p) => p.current_stock <= p.minimum_stock);
const pending = (db: DB) => db.orders.filter((o) => o.status === "Pending");
const recentShortfalls = (db: DB) => [...db.shortfalls].sort((a, b) => b.recorded_at.localeCompare(a.recorded_at)).slice(0, 5);

function summary(db: DB): BusinessSummary {
  const low = lowStock(db);
  const pend = pending(db);
  const short = recentShortfalls(db);
  const top = topMovers(db);
  const text = [
    low.length ? `${low.length} product(s) at or below minimum: ${low.map((p) => p.name).join(", ")}.` : "No product is below minimum.",
    pend.length ? `${pend.length} order(s) wait for approval.` : "No orders wait for approval.",
    short.length ? `Latest shortfall: ${short[0]?.product_name}, ${short[0]?.shortfall_quantity} short.` : "No delivery shortfalls.",
    top.length ? `Top mover this month: ${top[0]?.product_name}.` : "",
  ].join(" ");
  return {
    source: "fallback",
    summary: text.trim(),
    low_stock_products: low.map(({ name, current_stock, minimum_stock }) => ({ name, current_stock, minimum_stock })),
    pending_orders: pend.map(({ product_name, quantity }) => ({ product_name, quantity })),
    recent_shortfalls: short.map(({ product_name, shortfall_quantity }) => ({ product_name, shortfall_quantity })),
    top_moving_products: top.map(({ product_name, movement_quantity }) => ({ product_name, movement_quantity })),
  };
}

function chat(db: DB, message: string): AiChatResponse {
  const q = message.toLowerCase();
  if (/below|low|minimum/.test(q)) {
    const low = lowStock(db);
    return { answer: low.length ? `${low.length} below minimum: ${low.map((p) => `${p.name} (${p.current_stock}/${p.minimum_stock})`).join(", ")}.` : "No product is at or below minimum.", supporting_data: { low_stock: low } };
  }
  if (/pending|approval|waiting/.test(q)) {
    const o = pending(db);
    return { answer: o.length ? `${o.length} waiting: ${o.map((x) => `${x.product_name} x${x.quantity}`).join(", ")}.` : "Nothing waits for approval.", supporting_data: { pending_orders: o } };
  }
  if (/shortfall|short/.test(q)) {
    const s = recentShortfalls(db);
    return { answer: s.length ? s.map((x) => `${x.product_name}: ordered ${x.ordered_quantity}, got ${x.received_quantity}`).join("; ") + "." : "No shortfalls recorded.", supporting_data: { shortfalls: s } };
  }
  if (/moving|movement|highest|top/.test(q)) {
    const t = topMovers(db);
    return { answer: t.map((x) => `${x.product_name} (${x.movement_quantity} out)`).join(", ") + " over the last 30 days.", supporting_data: { top_moving_products: t } };
  }
  const p = db.products.find((x) => x.name.toLowerCase().split(" ").some((w) => w.length > 3 && q.includes(w)) || q.includes(x.sku.toLowerCase()));
  if (p) {
    const w = withStock(db, p);
    return { answer: `${w.name}: ${w.current_stock} ${w.unit} in stock (minimum ${w.minimum_stock}, target ${w.target_stock}).`, supporting_data: { product: w } };
  }
  return { answer: "Ask about low stock, pending orders, shortfalls, top movers, or a product's stock.", supporting_data: {} };
}

export function handle(method: string, url: string, body: unknown, token: string | null): unknown {
  const [path = "", qs = ""] = url.split("?");
  const q = new URLSearchParams(qs);
  const route = `${method} ${path}`;
  if (route === "POST /auth/login") {
    const b = body as LoginRequest;
    const a = accounts().find((x) => x.email === b.email && x.password === b.password);
    if (!a) throw new ApiFail(401, "invalid_credentials", "Wrong email or password");
    return { access_token: `mock-${a.id}`, token_type: "bearer", user: toUser(a) } satisfies LoginResponse;
  }
  if (route === "POST /auth/register") {
    const b = body as Partial<RegisterRequest> | null;
    if (
      typeof b?.name !== "string" ||
      !b.name.trim() ||
      typeof b.email !== "string" ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim()) ||
      typeof b.password !== "string" ||
      b.password.length < 12 ||
      b.password.length > 128
    ) {
      throw new ApiFail(422, "validation_error", "Name, email, and a password of at least 12 characters are required");
    }
    if (Object.keys(b).some((key) => !["name", "email", "password"].includes(key))) {
      throw new ApiFail(422, "validation_error", "Only name, email, and password are accepted");
    }
    const name = b.name.trim();
    const email = b.email.trim().toLowerCase();
    if (accounts().some((x) => x.email.toLowerCase() === email.toLowerCase())) throw new ApiFail(409, "email_taken", "Email already registered");
    const a: Acct = { id: uid(), name, email, role: "Warehouse Staff", password: b.password };
    localStorage.setItem(UKEY, JSON.stringify([...accounts().slice(DEMO_ACCOUNTS.length), a]));
    const entry: AuditEntry = { id: uid(), at: iso(Date.now()), user_name: a.name, role: a.role, action: "Registered account" };
    localStorage.setItem(AKEY, JSON.stringify([entry, ...audit()].slice(0, 200)));
    return { access_token: `mock-${a.id}`, token_type: "bearer", user: toUser(a) } satisfies LoginResponse;
  }
  if (route === "GET /settings") return { company_name: localStorage.getItem(CKEY) ?? "" };
  const acct = accounts().find((a) => `mock-${a.id}` === token);
  if (!acct) throw new ApiFail(401, "unauthorized", "Sign in first");
  const user = toUser(acct);
  if (route === "POST /auth/role") {
    const role = (body as { role?: Role }).role;
    if (role !== "Warehouse Staff" && role !== "Manager" && role !== "Admin") {
      throw new ApiFail(422, "validation_error", "Invalid role");
    }
    const mine = accounts().slice(DEMO_ACCOUNTS.length);
    if (!mine.some((a) => a.id === acct.id)) {
      throw new ApiFail(403, "forbidden", "Demo accounts are fixed");
    }
    localStorage.setItem(UKEY, JSON.stringify(mine.map((a) => (a.id === acct.id ? { ...a, role } : a))));
    return { ...user, role } satisfies User;
  }
  const can = (...roles: Role[]) => {
    if (!roles.includes(user.role)) throw new ApiFail(403, "forbidden", `${user.role} cannot do this`);
  };
  const db = load();

  const run = (): unknown => {
    if (route === "GET /auth/me") return user;
    if (route === "POST /auth/logout") return { ok: true };
    if (route === "PATCH /admin/settings") {
      can("Admin");
      const name = String((body as { company_name?: string }).company_name ?? "").trim().slice(0, 120);
      localStorage.setItem(CKEY, name);
      return { company_name: name };
    }
    if (route === "GET /users") {
      can(...MGR);
      return page(accounts().map(toUser));
    }
    if (route === "POST /users") {
      can("Admin");
      const b = body as { name: string; email: string; password: string; role: Role };
      if (b.password.length < 12) throw new ApiFail(422, "validation_error", "Password must contain at least 12 characters.");
      if (accounts().some((x) => x.email === b.email)) throw new ApiFail(409, "email_taken", "Email already registered");
      const a: Acct = { id: uid(), name: b.name, email: b.email, role: b.role, password: b.password };
      localStorage.setItem(UKEY, JSON.stringify([...accounts().slice(DEMO_ACCOUNTS.length), a]));
      return toUser(a);
    }
    const um = path.match(/^\/admin\/users\/([^/]+)$/);
    if (um && method === "PATCH") {
      can("Admin");
      const b = body as { role?: Role; is_active?: boolean };
      if (um[1] === user.id) throw new ApiFail(409, "conflict", "You cannot change your own access.");
      const mine = accounts().slice(DEMO_ACCOUNTS.length);
      const t = mine.find((x) => x.id === um[1]);
      if (!t) throw new ApiFail(DEMO_ACCOUNTS.some((x) => x.id === um[1]) ? 409 : 404, "conflict", "Demo accounts are fixed.");
      const next = b.is_active === false ? mine.filter((x) => x.id !== t.id) : mine.map((x) => (x.id === t.id && b.role ? { ...x, role: b.role } : x));
      localStorage.setItem(UKEY, JSON.stringify(next));
      return { ...toUser(t), role: b.role ?? t.role, is_active: b.is_active ?? true };
    }
    if (route === "GET /products") return page(db.products.map((p) => withStock(db, p)).sort((a, b) => a.name.localeCompare(b.name)));
    if (route === "POST /products") {
      can(...MGR);
      const b = body as CreateProductRequest;
      checkProduct(db, b);
      const t = iso(Date.now());
      const p: P = { ...b, id: uid(), created_at: t, updated_at: t };
      db.products.push(p);
      return withStock(db, p);
    }
    const pm = path.match(/^\/products\/([^/]+)$/);
    if (pm) {
      const p = must(db.products.find((x) => x.id === pm[1]), "Product");
      if (method === "PATCH") {
        can(...MGR);
        const next = { ...p, ...(body as UpdateProductRequest) };
        checkProduct(db, next, p.id);
        Object.assign(p, next, { updated_at: iso(Date.now()) });
      }
      return withStock(db, p);
    }
    if (route === "GET /stock-movements") {
      const pid = q.get("product_id");
      const all = db.movements.filter((m) => !pid || m.product_id === pid).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      return { items: all.slice(0, 100), total: all.length, page: 1, page_size: 100 };
    }
    if (route === "POST /stock-movements") {
      const b = body as CreateStockMovementRequest;
      const p = must(db.products.find((x) => x.id === b.product_id), "Product");
      if (!Number.isInteger(b.quantity) || b.quantity === 0 || (b.movement_type !== "ADJUSTMENT" && b.quantity < 0))
        throw new ApiFail(422, "invalid", "Quantity must be a whole number above 0 (adjustments may be negative)");
      const have = stockOf(db, p.id);
      const after = have + (b.movement_type === "OUT" ? -b.quantity : b.quantity);
      if (after < 0) throw new ApiFail(422, "insufficient_stock", `Only ${have} in stock`);
      const m = movement(p, b.movement_type, b.quantity, b.note ?? null, user, Date.now());
      db.movements.push(m);
      let auto: Order | null = null;
      if (b.movement_type === "OUT" && after <= p.minimum_stock && !db.orders.some((o) => o.product_id === p.id && OPEN.includes(o.status)))
        db.orders.push((auto = mkOrder(p, p.target_stock - after, true, "System")));
      return { movement: m, product: p, automatic_order: auto };
    }
    if (route === "GET /orders") {
      const productId = q.get("product_id");
      return page([...db.orders]
        .filter((o) => !productId || o.product_id === productId)
        .sort(newest));
    }
    if (route === "POST /orders") {
      const b = body as CreateOrderRequest;
      const p = must(db.products.find((x) => x.id === b.product_id), "Product");
      if (!Number.isInteger(b.quantity) || b.quantity <= 0) throw new ApiFail(422, "invalid", "Quantity must be a whole number above 0");
      const o = mkOrder(p, b.quantity, false, user.name);
      db.orders.push(o);
      return o;
    }
    const om = path.match(/^\/orders\/([^/]+)(?:\/(approve|reject|ordered|receive|cancel))?$/);
    if (om) {
      const o = must(db.orders.find((x) => x.id === om[1]), "Order");
      const act = om[2];
      if (!act) return o;
      const need = (...s: OrderStatus[]) => {
        if (!s.includes(o.status)) throw new ApiFail(409, "bad_status", `Order is ${o.status}`);
      };
      const now = Date.now();
      const done = (status: OrderStatus) => {
        o.status = status;
        o.updated_at = iso(now);
        return o;
      };
      if (act === "approve") {
        can(...MGR);
        need("Pending");
        o.approved_by = user.name;
        return done("Approved");
      }
      if (act === "reject") {
        can(...MGR);
        need("Pending");
        o.rejection_note = (body as RejectOrderRequest | undefined)?.note || null;
        return done("Rejected");
      }
      if (act === "ordered") {
        can(...MGR);
        need("Approved");
        o.ordered_at = iso(now);
        return done("Ordered");
      }
      if (act === "cancel") {
        can(...MGR);
        need("Pending", "Approved", "Ordered");
        return done("Cancelled");
      }
      need("Ordered", "Partially Received");
      const b = body as ReceiveOrderRequest;
      const remaining = o.quantity - o.received_quantity;
      if (!Number.isInteger(b.received_quantity) || b.received_quantity < 1 || b.received_quantity > remaining)
        throw new ApiFail(422, "invalid", `Received must be a whole number from 1 to ${remaining}`);
      const p = must(db.products.find((x) => x.id === o.product_id), "Product");
      o.received_quantity += b.received_quantity;
      const shortfall = o.quantity - o.received_quantity;
      if (shortfall === 0) o.received_at = iso(now);
      done(shortfall > 0 ? "Partially Received" : "Received");
      db.movements.push(movement(p, "IN", b.received_quantity, b.note || "Order received", user, now));
      let sid: string | null = null;
      if (shortfall > 0) {
        sid = uid();
        db.shortfalls.push({ id: sid, order_id: o.id, product_id: p.id, product_name: p.name, ordered_quantity: o.quantity, received_quantity: b.received_quantity, shortfall_quantity: shortfall, recorded_at: iso(now) });
      }
      return { order: o, shortfall, current_stock: stockOf(db, p.id), delivery_shortfall_id: sid } satisfies ReceiveOrderResponse;
    }
    if (route === "GET /dashboard") {
      const now = Date.now();
      const chart = Array.from({ length: 14 }, (_, i) => {
        const date = iso(now - (13 - i) * DAY).slice(0, 10);
        const day = db.movements.filter((m) => m.timestamp.slice(0, 10) === date);
        const sum = (t: MovementType) => day.filter((m) => m.movement_type === t).reduce((s, m) => s + m.quantity, 0);
        return { date, in_quantity: sum("IN"), out_quantity: sum("OUT") };
      });
      return {
        low_stock_count: lowStock(db).length,
        pending_approval_count: pending(db).length,
        delivery_shortfall_count: db.shortfalls.length,
        total_inventory_value: db.products.reduce((s, p) => s + stockOf(db, p.id) * p.unit_cost, 0),
        recent_movements: [...db.movements].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 8),
        movement_chart: chart,
      } satisfies DashboardMetrics;
    }
    if (route === "GET /audit") {
      can(...MGR);
      return page(audit());
    }
    if (route === "POST /ai/chat") return chat(db, (body as { message: string }).message);
    if (route === "GET /ai/summary") return summary(db);
    if (route === "POST /admin/reset") {
      can("Admin");
      Object.assign(db, seed());
      return { reset: true, seeded_products: db.products.length, seeded_users: DEMO_ACCOUNTS.length, seeded_movements: db.movements.length };
    }
    throw new ApiFail(404, "not_found", `${route} not found`);
  };

  const out = run();
  save(db);
  if (method !== "GET" && route !== "POST /auth/logout" && route !== "POST /ai/chat") {
    const e: AuditEntry = { id: uid(), at: iso(Date.now()), user_name: user.name, role: user.role, action: say(route) };
    localStorage.setItem(AKEY, JSON.stringify([e, ...audit()].slice(0, 200)));
  }
  return out;
}
