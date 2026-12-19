export type Customer = { id: string; name: string; city: string; phone: string; orders: number; units: number; spent: number; last_purchase: string };
export type Purchase = { id: string; date: string; product_id: string; product_name: string; quantity: number; amount: number };
export type CustomerDetail = Customer & { purchases: Purchase[]; top_products: { name: string; units: number }[] };
export type Analytics = {
  totals: { revenue: number; units: number; customers: number; avg_order: number };
  revenue_by_day: { date: string; revenue: number; units: number }[];
  products: { id: string; name: string; sku: string; units: number; revenue: number; trend: number }[];
  by_supplier: { name: string; revenue: number }[];
  by_weekday: { day: string; orders: number }[];
  top_customers: { name: string; spent: number }[];
};
type P = { id: string; name: string; sku: string; unit_cost: number; supplier_name: string };

const DAY = 864e5;
const NAMES: [string, string][] = [
  ["Himalayan Bakery", "Kathmandu"], ["Everest Sweets", "Lalitpur"], ["Pokhara Cafe Co.", "Pokhara"], ["Kathmandu Kitchen", "Kathmandu"],
  ["Lumbini Foods", "Bhairahawa"], ["Namaste Mart", "Biratnagar"], ["Bhaktapur Dairy Shop", "Bhaktapur"], ["Patan Pastries", "Lalitpur"],
  ["Dharan Catering", "Dharan"], ["Chitwan Bites", "Bharatpur"],
];

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

function build(products: P[]) {
  const r = rng(7);
  const today = Math.floor(Date.now() / DAY) * DAY;
  const customers = NAMES.map(([name, city], i) => ({ id: `c${i + 1}`, name, city, phone: `98${String(41000000 + i * 137291).slice(0, 8)}` }));
  const purchases: (Purchase & { customer_id: string })[] = [];
  if (!products.length) return { customers, purchases };
  for (let i = 0; i < 180; i++) {
    const c = customers[Math.floor(r() ** 1.6 * customers.length)]!;
    const p = products[Math.floor(r() ** 1.8 * products.length)]!;
    const quantity = 1 + Math.floor(r() * 18);
    const age = Math.floor(r() ** 0.8 * 90);
    purchases.push({
      id: `s${i + 1}`, customer_id: c.id, product_id: p.id, product_name: p.name, quantity,
      amount: Math.round(quantity * p.unit_cost * 1.25), date: new Date(today - age * DAY + 36e5 * (6 + Math.floor(r() * 12))).toISOString(),
    });
  }
  purchases.sort((a, b) => b.date.localeCompare(a.date));
  return { customers, purchases };
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function customersOf(products: P[]): Customer[] {
  const { customers, purchases } = build(products);
  return customers.map((c) => {
    const ps = purchases.filter((p) => p.customer_id === c.id);
    return { id: c.id, name: c.name, city: c.city, phone: c.phone, orders: ps.length, units: sum(ps.map((p) => p.quantity)), spent: sum(ps.map((p) => p.amount)), last_purchase: ps[0]?.date ?? "" };
  });
}

export function customerOf(products: P[], id: string): CustomerDetail | undefined {
  const c = customersOf(products).find((x) => x.id === id);
  if (!c) return undefined;
  const purchases = build(products).purchases.filter((p) => p.customer_id === id).map(({ customer_id: _c, ...p }) => p);
  const by = new Map<string, number>();
  for (const p of purchases) by.set(p.product_name, (by.get(p.product_name) ?? 0) + p.quantity);
  const top_products = [...by].map(([name, units]) => ({ name, units })).sort((a, b) => b.units - a.units).slice(0, 5);
  return { ...c, purchases, top_products };
}

export function analyticsOf(products: P[]): Analytics {
  const { customers, purchases } = build(products);
  const today = Math.floor(Date.now() / DAY) * DAY;
  const ago = (iso: string) => Math.floor((today - Math.floor(Date.parse(iso) / DAY) * DAY) / DAY);
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(today - (29 - i) * DAY).toISOString().slice(0, 10);
    const ps = purchases.filter((p) => p.date.slice(0, 10) === d);
    return { date: d, revenue: sum(ps.map((p) => p.amount)), units: sum(ps.map((p) => p.quantity)) };
  });
  const prod = products.map((p) => {
    const ps = purchases.filter((x) => x.product_id === p.id);
    const recent = sum(ps.filter((x) => ago(x.date) < 15).map((x) => x.amount));
    const before = sum(ps.filter((x) => ago(x.date) >= 15 && ago(x.date) < 30).map((x) => x.amount));
    return { id: p.id, name: p.name, sku: p.sku, units: sum(ps.map((x) => x.quantity)), revenue: sum(ps.map((x) => x.amount)), trend: before ? Math.round(((recent - before) / before) * 100) : recent ? 100 : 0 };
  }).sort((a, b) => b.revenue - a.revenue);
  const sup = new Map<string, number>();
  for (const p of products) sup.set(p.supplier_name, (sup.get(p.supplier_name) ?? 0) + (prod.find((x) => x.id === p.id)?.revenue ?? 0));
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => ({ day, orders: 0 }));
  for (const p of purchases) wd[new Date(p.date).getUTCDay()]!.orders++;
  const revenue = sum(purchases.map((p) => p.amount));
  return {
    totals: { revenue, units: sum(purchases.map((p) => p.quantity)), customers: customers.length, avg_order: purchases.length ? Math.round(revenue / purchases.length) : 0 },
    revenue_by_day: days,
    products: prod,
    by_supplier: [...sup].map(([name, revenue]) => ({ name, revenue })).filter((s) => s.revenue).sort((a, b) => b.revenue - a.revenue),
    by_weekday: wd,
    top_customers: customersOf(products).sort((a, b) => b.spent - a.spent).slice(0, 5).map((c) => ({ name: c.name, spent: c.spent })),
  };
}
