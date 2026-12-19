import type { Metadata } from "next";
import { Google_Sans_Code, Google_Sans_Flex } from "next/font/google";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Logo } from "@repo/ui/icon";
import "./landing.css";

const flex = Google_Sans_Flex({ subsets: ["latin"], variable: "--sp-flex", display: "swap" });
const code = Google_Sans_Code({ subsets: ["latin"], variable: "--sp-code", display: "swap" });

export const metadata: Metadata = {
  title: "SupplySync | Your inventory, on autopilot.",
  description:
    "SupplySync tracks every stock movement, raises a reorder request when stock runs low and sends it to a manager for approval.",
};

const steps = [
  { title: "Stock movement", body: "Warehouse staff record stock in, stock out and adjustments. Each one keeps the product, quantity, user, time and an optional note." },
  { title: "Low-stock detection", body: "After every stock out, SupplySync calculates current stock and compares it with the product's minimum level." },
  { title: "Automatic reorder request", body: "If stock is at or below the minimum and no order is open, a pending request is created. The suggested quantity is target stock minus current stock." },
  { title: "Manager approval", body: "A manager approves the request or rejects it with a note. Automatic requests are clearly marked." },
  { title: "Goods receiving", body: "When the delivery arrives, staff receive it against the order. Stock goes up through a movement, never by editing a number." },
  { title: "Shortfall detection", body: "If less arrives than was ordered, the order shows as partially received so the gap is not lost." },
];

const features = [
  { title: "Stock comes from movements", body: "Current stock is always calculated from the movement history. There is no number to overwrite, so the history explains every count." },
  { title: "Reorders without chasing", body: "Low stock turns into a pending request on its own, and SupplySync will not raise a second one while an order is still open." },
  { title: "Approvals that follow roles", body: "Admin, Manager and Warehouse Staff each get the access they need. The backend enforces it, not just the menu." },
  { title: "An assistant for questions", body: "Ask the AI assistant about stock levels and orders instead of searching through tables." },
];

const roles = [
  { name: "Admin", body: "Full access across products, stock, orders and approvals." },
  { name: "Manager", body: "Manages products, stock and orders, and approves or rejects reorder requests." },
  { name: "Warehouse Staff", body: "Records stock movements, creates orders and receives goods. Cannot approve orders." },
];

const sample = [
  { name: "Espresso beans 1 kg", sku: "BEAN-1KG", stock: 4, min: 10, qty: 36, status: "Pending", auto: true },
  { name: "Paper cups 12 oz", sku: "CUP-12", stock: 120, min: 200, qty: 880, status: "Pending", auto: true },
  { name: "Oat milk 1 L", sku: "MILK-OAT", stock: 18, min: 24, qty: 78, status: "Approved", auto: true },
];

export default function Home() {
  return (
    <div className={`sp ${flex.variable} ${code.variable}`}>
      <header className="sp-nav">
        <div className="sp-wrap sp-nav-in">
          <Link href="/" className="sp-brand" aria-label="SupplySync home">
            <Logo size={26} />
            <span>SupplySync</span>
          </Link>
          <nav className="sp-links" aria-label="Sections">
            <a href="#how">How it works</a>
            <a href="#features">Features</a>
            <a href="#roles">Roles</a>
          </nav>
          <Link href="/login" className="sp-btn sp-btn-orange sp-btn-sm">
            Sign in <ArrowUpRight size={16} aria-hidden />
          </Link>
        </div>
      </header>

      <main>
        <section className="sp-hero">
          <div className="sp-wrap">
            <p className="sp-kicker">Inventory automation</p>
            <h1>Your inventory, on autopilot.</h1>
            <p className="sp-lede">
              SupplySync tracks every stock movement, raises a reorder request when stock runs low and sends it to a manager for approval.
            </p>
            <div className="sp-cta">
              <Link href="/login" className="sp-btn sp-btn-orange">
                Sign in <ArrowRight size={18} aria-hidden />
              </Link>
              <a href="#how" className="sp-btn sp-btn-line">See how it works</a>
            </div>
            <p className="sp-chip" aria-hidden>
              <span>$</span> stock_out <i>→</i> low_stock <i>→</i> reorder_request
            </p>

            <figure className="sp-window" aria-label="Sample low-stock view">
              <div className="sp-window-bar">
                <span className="sp-dots" aria-hidden><b /><b /><b /></span>
                <span className="sp-window-title">Low stock · 3 items</span>
                <span className="sp-tag">Sample data</span>
              </div>
              <div className="sp-table" role="table" aria-label="Low-stock products">
                <div className="sp-row sp-row-h" role="row">
                  <span role="columnheader">Product</span>
                  <span role="columnheader">Stock</span>
                  <span role="columnheader">Min</span>
                  <span role="columnheader">Suggested</span>
                  <span role="columnheader">Order</span>
                </div>
                {sample.map((r) => (
                  <div className="sp-row" role="row" key={r.sku}>
                    <span role="cell" className="sp-prod"><strong>{r.name}</strong><em>{r.sku}</em></span>
                    <span role="cell" className="sp-num sp-low">{r.stock}</span>
                    <span role="cell" className="sp-num">{r.min}</span>
                    <span role="cell" className="sp-num">+{r.qty}</span>
                    <span role="cell"><b className={r.status === "Approved" ? "sp-pill sp-pill-ok" : "sp-pill"}>{r.status}</b>{r.auto ? <small>Auto</small> : null}</span>
                  </div>
                ))}
              </div>
              <p className="sp-log">stock_out → stock 4 ≤ min 10 → pending reorder created, suggested 36 (target 40 − stock 4)</p>
            </figure>
          </div>
        </section>

        <section id="how" className="sp-sec sp-sec-dark">
          <div className="sp-wrap">
            <p className="sp-kicker sp-kicker-hot">How it works</p>
            <h2>From a stock movement to a received order.</h2>
            <ol className="sp-steps">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <span className="sp-step-n">{String(i + 1).padStart(2, "0")}</span>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="sp-sec">
          <div className="sp-wrap">
            <p className="sp-kicker">Features</p>
            <h2>Built around the reorder.</h2>
            <div className="sp-cards">
              {features.map((f) => (
                <article key={f.title} className="sp-card">
                  <h3>{f.title}</h3>
                  <p>{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="roles" className="sp-sec sp-sec-tint">
          <div className="sp-wrap">
            <p className="sp-kicker">Roles</p>
            <h2>The right access for each person.</h2>
            <div className="sp-roles">
              {roles.map((r) => (
                <div key={r.name} className="sp-role">
                  <h3>{r.name}</h3>
                  <p>{r.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="sp-final">
          <div className="sp-wrap">
            <h2>See your stock, orders and approvals in one place.</h2>
            <Link href="/login" className="sp-btn sp-btn-orange">
              Sign in to SupplySync <ArrowRight size={18} aria-hidden />
            </Link>
          </div>
        </section>
      </main>

      <footer className="sp-foot">
        <div className="sp-wrap sp-foot-in">
          <span className="sp-brand"><Logo size={22} /><span>SupplySync</span></span>
          <span>Your inventory, on autopilot.</span>
          <Link href="/login">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
