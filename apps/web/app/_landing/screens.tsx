import { Logo } from "@repo/ui/icon";
import { ArrowsLeftRight as ArrowLeftRight, ClipboardText as ClipboardList, SquaresFour as LayoutDashboard, ChartLineUp, ListChecks, Package, Sparkle as Sparkles, Truck, UsersThree } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

/* Illustrative screens drawn in HTML at a fixed 1200 x 694 canvas. Sample data only. */

const nav = [
  { label: "Dashboard", Icon: LayoutDashboard },
  { label: "Products", Icon: Package },
  { label: "Suppliers", Icon: Truck },
  { label: "Customers", Icon: UsersThree },
  { label: "Analytics", Icon: ChartLineUp },
  { label: "Stock movements", Icon: ArrowLeftRight },
  { label: "Orders", Icon: ClipboardList },
  { label: "AI assistant", Icon: Sparkles },
  { label: "Audit log", Icon: ListChecks },
];

function Shell({ active, title, sub, action, children }: { active: string; title: string; sub: string; action?: string; children: ReactNode }) {
  return (
    <div className="ss">
      <aside className="ss-side">
        <div className="ss-logo"><Logo size={20} />SupplySync</div>
        {nav.map(({ label, Icon }) => (
          <div key={label} className={label === active ? "ss-nav is-on" : "ss-nav"}><Icon size={16} />{label}</div>
        ))}
        <div className="ss-user"><b>Mohan Manager</b><span>Manager</span></div>
      </aside>
      <section className="ss-main">
        <header className="ss-head">
          <div><h4>{title}</h4><p>{sub}</p></div>
          {action ? <span className="ss-btn">{action}</span> : null}
        </header>
        {children}
        <span className="ss-sample">Sample data</span>
      </section>
    </div>
  );
}

const bars = [38, 52, 44, 61, 35, 70, 48, 56, 42, 66, 58, 74, 50, 83];

export function DashboardScreen() {
  const stats = [
    ["Products", "42", "in the catalogue"],
    ["Low stock", "3", "at or below minimum"],
    ["Open orders", "5", "pending or approved"],
    ["Awaiting approval", "2", "automatic requests"],
  ];
  return (
    <Shell active="Dashboard" title="Good morning, Mohan." sub="Here's what's happening across your supply chain today." action="+ New order">
      <div className="ss-stats">
        {stats.map(([k, v, s], i) => (
          <div key={k} className={i === 1 ? "ss-card ss-stat is-hot" : "ss-card ss-stat"}><span>{k}</span><b>{v}</b><small>{s}</small></div>
        ))}
      </div>
      <div className="ss-split">
        <div className="ss-card ss-chart">
          <span className="ss-cap">Stock movements · last 14 days</span>
          <div className="ss-bars">{bars.map((h, i) => <i key={i} style={{ height: `${h}%` }} className={i > 10 ? "is-hot" : ""} />)}</div>
        </div>
        <div className="ss-card ss-list">
          <span className="ss-cap">Needs attention</span>
          {[["Espresso beans 1 kg", "4 left", "Pending"], ["Paper cups 12 oz", "120 left", "Pending"], ["Oat milk 1 L", "18 left", "Approved"]].map(([n, s, st]) => (
            <div key={n} className="ss-li"><span>{n}<small>{s}</small></span><em className={st === "Approved" ? "ss-pill ok" : "ss-pill"}>{st}</em></div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function ProductsScreen() {
  const rows = [
    ["Espresso beans 1 kg", "BEAN-1KG", "bag", 4, 10, 40, "North Ridge Roasters"],
    ["Paper cups 12 oz", "CUP-12", "sleeve", 120, 200, 1000, "Pack & Co"],
    ["Oat milk 1 L", "MILK-OAT", "carton", 18, 24, 96, "Green Valley"],
    ["Cane sugar 5 kg", "SUG-5KG", "bag", 36, 12, 48, "Green Valley"],
    ["Filter papers", "FLT-V60", "box", 22, 10, 60, "Pack & Co"],
    ["Cleaning tablets", "CLN-TAB", "tub", 9, 4, 20, "Bright Supply"],
    ["Vanilla syrup 750 ml", "SYR-VAN", "bottle", 15, 6, 36, "Sweet House"],
  ] as const;
  return (
    <Shell active="Products" title="Products" sub="Current stock is calculated from movements." action="+ New product">
      <div className="ss-card ss-table">
        <div className="ss-tr ss-th ss-cols-prod"><span>Product</span><span>Unit</span><span>Stock</span><span>Min</span><span>Target</span><span>Supplier</span></div>
        {rows.map(([n, sku, u, s, m, t, sup]) => (
          <div key={sku} className="ss-tr ss-cols-prod">
            <span className="ss-name">{n}<small>{sku}</small></span><span>{u}</span>
            <span className={s <= m ? "ss-num is-low" : "ss-num"}>{s}</span><span className="ss-num">{m}</span><span className="ss-num">{t}</span><span>{sup}</span>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function OrdersScreen() {
  const rows = [
    ["ORD-1042", "Espresso beans 1 kg", "36", "Pending", true],
    ["ORD-1041", "Paper cups 12 oz", "880", "Pending", true],
    ["ORD-1039", "Oat milk 1 L", "78", "Approved", true],
    ["ORD-1036", "Cane sugar 5 kg", "24", "Received", false],
    ["ORD-1034", "Filter papers", "40", "Partially received", false],
    ["ORD-1031", "Vanilla syrup 750 ml", "24", "Rejected", false],
  ] as const;
  return (
    <Shell active="Orders" title="Orders" sub="Automatic requests are marked so nothing slips through." action="+ New order">
      <div className="ss-split ss-split-orders">
        <div className="ss-card ss-table">
          <div className="ss-tr ss-th ss-cols-ord"><span>Order</span><span>Product</span><span>Qty</span><span>Status</span></div>
          {rows.map(([id, n, q, st, auto]) => (
            <div key={id} className="ss-tr ss-cols-ord">
              <span className="ss-name">{id}{auto ? <small>Auto-generated</small> : null}</span><span>{n}</span><span className="ss-num">{q}</span>
              <span><em className={st === "Received" || st === "Approved" ? "ss-pill ok" : st === "Rejected" ? "ss-pill no" : "ss-pill"}>{st}</em></span>
            </div>
          ))}
        </div>
        <div className="ss-card ss-detail">
          <span className="ss-cap">ORD-1042</span>
          <h5>Espresso beans 1 kg</h5>
          <p>Stock 4, minimum 10. Suggested 36 = target 40 − stock 4.</p>
          <div className="ss-actions"><span className="ss-btn">Approve</span><span className="ss-btn ghost">Reject</span></div>
        </div>
      </div>
    </Shell>
  );
}

export function AssistantScreen() {
  return (
    <Shell active="AI assistant" title="AI assistant" sub="Ask about stock levels and orders.">
      <div className="ss-chat">
        <div className="ss-msg me">Which products are below their minimum right now?</div>
        <div className="ss-msg bot">
          Three products are at or below minimum:
          <ul><li>Espresso beans 1 kg: 4 left, minimum 10</li><li>Paper cups 12 oz: 120 left, minimum 200</li><li>Oat milk 1 L: 18 left, minimum 24</li></ul>
          Two have pending automatic orders waiting for approval.
        </div>
        <div className="ss-msg me">Show me the pending ones.</div>
        <div className="ss-msg bot">ORD-1042 (36 units) and ORD-1041 (880 units). Both were created automatically after a stock out.</div>
        <div className="ss-input">Ask anything about your stock…</div>
      </div>
    </Shell>
  );
}

export function AuditScreen() {
  const rows = [
    ["09:42", "Mohan Manager", "Approved ORD-1039 (Oat milk 1 L, 78)"],
    ["09:15", "System", "Created ORD-1042 for Espresso beans 1 kg after stock out"],
    ["08:58", "Sita Staff", "Recorded sale of 6 × Espresso beans 1 kg"],
    ["08:31", "Mohan Manager", "Changed minimum stock of Paper cups 12 oz to 200"],
    ["Yesterday", "Sita Staff", "Received ORD-1034: 22 of 40 filter papers"],
    ["Yesterday", "Mohan Manager", "Rejected ORD-1031 (Vanilla syrup 750 ml)"],
  ] as const;
  return (
    <Shell active="Audit log" title="Audit log" sub="Who changed what, newest first.">
      <div className="ss-card ss-table">
        <div className="ss-tr ss-th ss-cols-aud"><span>When</span><span>User</span><span>Action</span></div>
        {rows.map(([t, u, a]) => (
          <div key={t + a} className="ss-tr ss-cols-aud"><span className="ss-num">{t}</span><span className="ss-name">{u}</span><span>{a}</span></div>
        ))}
      </div>
    </Shell>
  );
}
