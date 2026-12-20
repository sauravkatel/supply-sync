import { Logo } from "@repo/ui/icon";
import { ArrowsLeftRight as ArrowLeftRight, ClipboardText as ClipboardList, SquaresFour as LayoutDashboard, ChartLineUp, ListChecks, Package, Sparkle as Sparkles, Truck, UsersThree } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";

/* Illustrative screens drawn in HTML at a fixed 1200 x 694 canvas. They mirror the real pages. */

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

function Shell({ active, title, sub, children }: { active: string; title: string; sub: string; children: ReactNode }) {
  return (
    <div className="ss">
      <aside className="ss-side">
        <div className="ss-logo"><Logo size={20} />SupplySync</div>
        {nav.map(({ label, Icon }) => (
          <div key={label} className={label === active ? "ss-nav is-on" : "ss-nav"}><Icon size={16} />{label}</div>
        ))}
        <div className="ss-user"><i className="ss-av">MM</i><div><b>Mohan Manager</b><span>Manager</span></div></div>
      </aside>
      <section className="ss-main">
        <header className="ss-head">
          <div><h4>{title}</h4><p>{sub}</p></div>
          <span className="ss-btn">+ New order</span>
        </header>
        {children}
      </section>
    </div>
  );
}

const inBars = [16, 28, 64, 14, 13, 18, 60, 5, 23, 62, 10, 15, 70, 307];
const outBars = [18, 12, 41, 17, 9, 27, 17, 11, 24, 29, 33, 33, 6, 23];

/** Smooth path through points (same look as the real dashboard's curved areas). */
function curve(pts: [number, number][]) {
  let d = `M${pts[0]![0]},${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!;
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  return d;
}

function MiniArea() {
  const W = 700, H = 110, top = 6, max = 320;
  const xy = (arr: readonly number[]): [number, number][] => arr.map((v, i) => [(i / (arr.length - 1)) * W, H - (v / max) * (H - top)]);
  const series = [
    { arr: inBars, color: "var(--orange)", id: "in" },
    { arr: outBars, color: "var(--peach)", id: "out" },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height: 110, display: "block" }} role="img" aria-label="Stock in and out over 14 days">
      <defs>
        {series.map((x) => (
          <linearGradient key={x.id} id={`ss-fill-${x.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={x.color} stopOpacity="0.35" />
            <stop offset="95%" stopColor={x.color} stopOpacity="0.02" />
          </linearGradient>
        ))}
      </defs>
      {[0, 0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={H - f * (H - top)} y2={H - f * (H - top)} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />)}
      {[series[1]!, series[0]!].map((x) => {
        const pts = xy(x.arr), line = curve(pts);
        return (
          <g key={x.id}>
            <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#ss-fill-${x.id})`} />
            <path d={line} fill="none" stroke={x.color} strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </g>
        );
      })}
    </svg>
  );
}

export function DashboardScreen() {
  const stats = [
    ["Inventory value", "Rs 8,317,524", "Across 50 products", false],
    ["Low-stock products", "1", "Need attention", true],
    ["Pending approvals", "8", "Waiting on a manager", false],
    ["Delivery shortfalls", "30", "Received less than ordered", true],
  ] as const;
  const recent = [
    ["Dec 20", "Natural Cocoa Powder", "OUT", 20, "Saurav"],
    ["Dec 20", "Basmati Rice", "OUT", 3, "Roshan KC"],
    ["Dec 20", "Basmati Rice", "ADJUSTMENT", 2, "Hari Prasad Joshi"],
    ["Dec 20", "Basmati Rice", "IN", 38, "Deepak Gautam"],
    ["Dec 20", "Shipping Carton", "IN", 50, "Saurav"],
  ] as const;
  return (
    <Shell active="Dashboard" title="Good afternoon, Mohan Manager." sub="Here's what's happening across your supply chain today.">
      <div className="ss-stats">
        {stats.map(([k, v, s, hot]) => (
          <div key={k} className={hot ? "ss-card ss-stat is-hot" : "ss-card ss-stat"}><span>{k}</span><b>{v}</b><small>{s}</small></div>
        ))}
      </div>
      <div className="ss-card">
        <div className="ss-toolbar">
          <span className="ss-cap">Stock movement · units received and used per day</span>
          <span className="ss-acts"><b>7D</b><b className="is-on">14D</b></span>
        </div>
        <MiniArea />
        <div className="ss-legend"><span><i className="is-hot" />Stock in</span><span><i />Stock out</span></div>
      </div>
      <div className="ss-split is-dash">
        <div className="ss-card ss-table">
          <div className="ss-toolbar"><span className="ss-cap ss-cap-pad">Recent stock movements</span><small className="ss-more">View all →</small></div>
          <div className="ss-tr ss-th ss-cols-mov"><span>When</span><span>Product</span><span>Type</span><span>Qty</span><span>By</span></div>
          {recent.map(([w, n, t, q, u]) => (
            <div key={`${w}-${n}-${t}-${q}`} className="ss-tr ss-cols-mov"><span>{w}</span><span>{n}</span><span><em className="ss-pill">{t}</em></span><span>{q}</span><span>{u}</span></div>
          ))}
        </div>
        <div className="ss-card">
          <div className="ss-toolbar"><span className="ss-cap">Business summary</span><span className="ss-btn">Generate</span></div>
          <p className="ss-note">Generate a briefing built from live data.</p>
        </div>
      </div>
    </Shell>
  );
}

export function ProductsScreen() {
  const rows = [
    ["Baking powder", "BKP-5", "5kg tub", 20, 8, 30, "Koshi Traders", "Rs 1,900"],
    ["Cocoa powder", "COC-10", "10kg bag", 5, 5, 20, "Himal Foods", "Rs 9,800"],
    ["Milk powder", "MLK-25", "25kg bag", 17, 6, 24, "Dairy Dhankuta", "Rs 14,500"],
    ["Palm oil", "OIL-20", "20L drum", 51, 15, 60, "Everest Oils", "Rs 4,800"],
    ["Salt", "SLT-1", "1kg pack", 189, 100, 400, "Himal Salt", "Rs 25"],
    ["Wheat flour", "FLR-50", "50kg bag", 28, 30, 120, "Biratnagar Mills", "Rs 2,400"],
  ] as const;
  return (
    <Shell active="Products" title="Products" sub="Stock is calculated from movements, never edited.">
      <div className="ss-toolbar">
        <span className="ss-cap">50 products</span>
        <span className="ss-btn ghost">Draft orders</span><span className="ss-btn ghost">Needs reorder</span><span className="ss-btn ghost">Export CSV</span><span className="ss-btn">Add product</span>
      </div>
      <div className="ss-card ss-table">
        <div className="ss-tr ss-th ss-cols-prod"><span>Product</span><span>Unit</span><span>In stock</span><span>Min</span><span>Target</span><span>Supplier</span><span>Unit cost</span></div>
        {rows.map(([n, sku, u, s, m, t, sup, c]) => (
          <div key={sku} className="ss-tr ss-cols-prod">
            <span className="ss-name">{n}<small>{sku}</small></span><span>{u}</span>
            <span className={s <= m ? "ss-num is-low" : "ss-num"}>{s}</span><span className="ss-num">{m}</span><span className="ss-num">{t}</span><span>{sup}</span><span className="ss-num">{c}</span>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function OrdersScreen() {
  const rows = [
    ["Wheat flour", "Biratnagar Mills", "90", "—", "Pending", "Auto", "System", "Dec 19, 4:36 PM", true],
    ["Cocoa powder", "Himal Foods", "15", "—", "Pending", "", "Sita Staff", "Dec 19, 11:40 AM", true],
    ["Palm oil", "Everest Oils", "40", "—", "Rejected", "Enough stock for now", "Sita Staff", "Dec 11, 5:36 PM", false],
    ["Salt", "Himal Salt", "300", "240", "Partially Received", "Short 60", "System", "Dec 7, 5:36 PM", false],
    ["Sugar", "Koshi Traders", "75", "75", "Received", "", "Sita Staff", "Nov 29, 5:36 PM", false],
  ] as const;
  return (
    <Shell active="Orders" title="Orders" sub="Pending, approve, order, receive. Short deliveries are flagged.">
      <div className="ss-toolbar">
        <span className="ss-btn ghost">All orders</span><span className="ss-btn">New reorder request</span>
      </div>
      <div className="ss-card ss-table">
        <div className="ss-tr ss-th ss-cols-ord"><span>Product</span><span>Ordered</span><span>Received</span><span>Status</span><span>Created</span><span /></div>
        {rows.map(([n, sup, q, r, st, note, by, at, open]) => (
          <div key={n} className="ss-tr ss-cols-ord">
            <span className="ss-name">{n}<small>{sup}</small></span><span className="ss-num">{q}</span><span className="ss-num">{r}</span>
            <span><em className={st === "Received" ? "ss-pill ok" : st === "Rejected" ? "ss-pill no" : "ss-pill"}>{st}</em>{note ? <small className="ss-note">{note}</small> : null}</span>
            <span className="ss-name">{by}<small>{at}</small></span>
            <span className="ss-acts">{open ? <><b>Approve</b><b>Reject</b><b>Cancel</b></> : null}</span>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export function AssistantScreen() {
  const ask = [
    ["Which products are below minimum stock?", "Spot what needs restocking"],
    ["What orders are waiting for approval?", "Pending reorder requests"],
    ["Which products have the highest stock movement?", "Your fastest movers"],
    ["Show recent delivery shortfalls.", "Short or missing deliveries"],
  ] as const;
  return (
    <Shell active="AI assistant" title="AI assistant" sub="Answers come from live inventory data.">
      <div className="ss-ask">
        <h5>What do you want to know about your stock?</h5>
        <p>Pick a question or type your own below.</p>
        <div className="ss-sugs">
          {ask.map(([q, s]) => <div key={q} className="ss-card ss-sug">{q}<small>{s}</small></div>)}
        </div>
      </div>
      <div className="ss-input">Ask anything about your stock…<i>↑</i></div>
    </Shell>
  );
}

export function AuditScreen() {
  const rows = [
    ["Dec 19, 4:36 PM", "Sita Staff", "Warehouse Staff", "Recorded stock movement"],
    ["Dec 19, 3:12 PM", "Mohan Manager", "Manager", "Order approve"],
    ["Dec 19, 11:40 AM", "Sita Staff", "Warehouse Staff", "Created order"],
    ["Dec 18, 4:05 PM", "Mohan Manager", "Manager", "Updated product"],
    ["Dec 18, 10:20 AM", "Asha Admin", "Admin", "Created product"],
    ["Dec 17, 2:48 PM", "Mohan Manager", "Manager", "Order reject"],
  ] as const;
  return (
    <Shell active="Audit log" title="Audit log" sub="Who changed what, newest first.">
      <div className="ss-card ss-table">
        <span className="ss-cap ss-cap-pad">{rows.length} entries</span>
        <div className="ss-tr ss-th ss-cols-aud"><span>When</span><span>User</span><span>Position</span><span>Action</span></div>
        {rows.map(([t, u, r, a]) => (
          <div key={t} className="ss-tr ss-cols-aud"><span className="ss-num">{t}</span><span className="ss-name">{u}</span><span><em className="ss-pill info">{r}</em></span><span>{a}</span></div>
        ))}
      </div>
    </Shell>
  );
}
