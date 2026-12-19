import type { Metadata } from "next";
import { Google_Sans_Code, Google_Sans_Flex } from "next/font/google";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Logo } from "@repo/ui/icon";
import { CopyChip } from "./_landing/copy-chip";
import { Effects } from "./_landing/effects";
import { Nav } from "./_landing/nav";
import { Showcase } from "./_landing/showcase";
import "./landing.css";

const flex = Google_Sans_Flex({ subsets: ["latin"], variable: "--sp-flex", display: "swap" });
const code = Google_Sans_Code({ subsets: ["latin"], variable: "--sp-code", display: "swap" });

export const metadata: Metadata = {
  title: "SupplySync | Your inventory, on autopilot.",
  description:
    "SupplySync tracks every stock movement, raises a reorder request when stock runs low and sends it to a manager for approval.",
};

const REPO = "https://github.com/sauravkatel/supply-sync";
const title = ["Your inventory,", "on autopilot."];

const steps = [
  { title: "Stock movement", body: "Warehouse staff record stock in, stock out and adjustments. Each one keeps the product, quantity, user, time and an optional note." },
  { title: "Low-stock detection", body: "After every stock out, SupplySync calculates current stock and compares it with the product's minimum level." },
  { title: "Automatic reorder request", body: "If stock is at or below the minimum and no order is open, a pending request is created. The suggested quantity is target stock minus current stock." },
  { title: "Manager approval", body: "A manager approves the request or rejects it with a note. Automatic requests are clearly marked." },
  { title: "Goods receiving", body: "When the delivery arrives, staff receive it against the order. Stock goes up through a movement, never by editing a number." },
  { title: "Shortfall detection", body: "If less arrives than was ordered, the order shows as partially received so the gap is not lost." },
];

const roles = [
  { name: "Admin", body: "Full access across products, stock, orders and approvals." },
  { name: "Manager", body: "Manages products, stock and orders, and approves or rejects reorder requests." },
  { name: "Warehouse Staff", body: "Records stock movements, creates orders and receives goods. Cannot approve orders." },
];

const faqs = [
  { q: "Where does current stock come from?", a: "It is always calculated from the movement history. There is no number to overwrite, so the history explains every count." },
  { q: "When is a reorder request created?", a: "After a stock out, if stock is at or below the minimum and no order is already open. The suggested quantity is target stock minus current stock." },
  { q: "Who can approve an order?", a: "Managers and admins approve a request or reject it with a note. Warehouse staff cannot approve orders." },
  { q: "What happens when a delivery is short?", a: "The order shows as partially received, so the gap between ordered and received is not lost." },
  { q: "How does receiving work?", a: "Staff receive the delivery against the order, and stock goes up through a movement rather than by editing a number." },
  { q: "What can the assistant do?", a: "Ask it about stock levels and orders instead of searching through tables." },
];

const enter = (i = 0) => ({ "data-enter": "", style: { "--enter-i": i } as CSSProperties });

function Fx() {
  return (
    <div className="sp-fx" aria-hidden>
      <span className="sp-fx-bg" />
      <span className="sp-fx-glow" />
      <span className="sp-fx-rings"><i className="sp-fx-ring" /><i className="sp-fx-ring sp-fx-ring-2" /></span>
      <span className="sp-fx-line sp-fx-t" />
      <span className="sp-fx-line sp-fx-b" />
      <span className="sp-fx-line sp-fx-l" />
      <span className="sp-fx-line sp-fx-r" />
      <span className="sp-fx-mark sp-fx-m1" />
      <span className="sp-fx-mark sp-fx-m2" />
      <span className="sp-fx-mark sp-fx-m3" />
      <span className="sp-fx-mark sp-fx-m4" />
      <span className="sp-fx-sheet sp-fx-s2" />
      <span className="sp-fx-sheet sp-fx-s1" />
    </div>
  );
}

function Feature({ cls, heading, body, children }: { cls: string; heading: string; body: string; children: React.ReactNode }) {
  return (
    <div {...enter()}>
      <article className={`sp-feature ${cls}`}>
        <div className="sp-feature-art">
          <Fx />
          {children}
        </div>
        <div className="sp-feature-copy">
          <h3>{heading}</h3>
          <p>{body}</p>
        </div>
      </article>
    </div>
  );
}

export default async function Home({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const charcoal = (await searchParams).theme === "charcoal";
  let w = 0;
  return (
    <div className={`sp ${flex.variable} ${code.variable}`} data-theme={charcoal ? "charcoal" : undefined}>
      <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.classList.add("sp-js")' }} />
      <Effects />
      <Nav />

      <main id="top">
        <div className="sp-hero">
          <div className="sp-hero-top">
            <div className="sp-hero-glow" aria-hidden>
              <div className="sp-hero-veil" />
              <div className="sp-hero-sun"><div className="sp-hero-sun-core" /></div>
            </div>
            <div className="sp-hero-copy sp-wrap">
              <a href="#how-it-works" className="sp-hero-pill">
                <Logo size={18} />
                <span><b>Reorders</b> without chasing</span>
                <ArrowRight className="arrow" aria-hidden />
              </a>
              <h1>
                {title.map((line, l) => (
                  <span className="sp-title-line" key={line}>
                    {line.split(" ").map((word) => (
                      <span key={w}>
                        <span className="sp-word"><span style={{ "--w": w++, "--l": l } as CSSProperties}>{word}</span></span>{" "}
                      </span>
                    ))}
                  </span>
                ))}
              </h1>
              <p>SupplySync tracks every stock movement, raises a reorder request when stock runs low and sends it to a manager for approval.</p>
              <div className="sp-hero-actions">
                <CopyChip label="git clone" text={REPO} />
                <Link href="/login" className="sp-btn sp-btn-light">
                  Sign in <ArrowRight className="arrow" aria-hidden />
                </Link>
              </div>
            </div>
          </div>
          <div className="sp-work">
            <Showcase />
          </div>
        </div>

        <section id="how-it-works" className="sp-sec">
          <div className="sp-wrap-wide">
            <div className="sp-sec-head" {...enter()}>
              <h2>From a stock movement to a received order</h2>
              <p>Six steps, each one recorded, so nothing about your stock is a guess.</p>
            </div>
            <ol className="sp-flow">
              {steps.map((s, i) => (
                <li key={s.title} {...enter(i % 3)}>
                  <span className="n">{String(i + 1).padStart(2, "0")}</span>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>

            <div className="sp-feats">
              <Feature cls="" heading="Stock comes from movements" body="Current stock is always calculated from the movement history. There is no number to overwrite, so the history explains every count.">
                <div className="sp-float">
                  <div className="sp-float-h">Espresso beans 1 kg <small>BEAN-1KG</small></div>
                  <div className="sp-row"><span>Stock in</span><b>+24</b></div>
                  <div className="sp-row"><span>Stock out</span><b>−8</b></div>
                  <div className="sp-row"><span>Stock out</span><b>−12</b></div>
                  <div className="sp-row"><span>Current stock</span><b className="hot">4</b></div>
                </div>
              </Feature>
              <Feature cls="flip is-dark" heading="Reorders without chasing" body="Low stock turns into a pending request on its own, and SupplySync will not raise a second one while an order is still open.">
                <div className="sp-float">
                  <div className="sp-float-h">Reorder request <span className="sp-badge">Pending</span></div>
                  <div className="sp-row"><span>Stock</span><b className="hot">4</b></div>
                  <div className="sp-row"><span>Minimum</span><b>10</b></div>
                  <div className="sp-row"><span>Target</span><b>40</b></div>
                  <div className="sp-row"><span>Suggested</span><b>36</b></div>
                </div>
              </Feature>
              <Feature cls="is-dawn" heading="Approvals that follow roles" body="Admin, Manager and Warehouse Staff each get the access they need. The backend enforces it, not just the menu.">
                <div className="sp-float">
                  <div className="sp-float-h">ORD-1042 <span className="sp-badge">Pending</span></div>
                  {roles.map((r) => (
                    <div className="sp-row" key={r.name}><span>{r.name}</span><b>{r.name === "Warehouse Staff" ? "No approval" : "Can approve"}</b></div>
                  ))}
                </div>
              </Feature>
              <Feature cls="flip" heading="An assistant for questions" body="Ask the AI assistant about stock levels and orders instead of searching through tables.">
                <div className="sp-float">
                  <div className="sp-bubble me">Which products are below their minimum?</div>
                  <div className="sp-bubble bot">Three: Espresso beans 1 kg, Paper cups 12 oz and Oat milk 1 L.</div>
                </div>
              </Feature>
            </div>
          </div>
        </section>

        <section id="try-it" className="sp-sec">
          <div className="sp-wrap-wide" {...enter()}>
            <div className="sp-try">
              <div className="sp-try-copy">
                <h2>Walk a reorder from stock out to approval</h2>
                <p>Sign in, record a stock out and watch a pending request appear for a manager to approve.</p>
                <CopyChip label="flow" text="stock_out → low_stock → reorder_request" />
                <div className="sp-try-actions">
                  <Link href="/login" className="sp-btn sp-btn-light">
                    Sign in <ArrowRight className="arrow" aria-hidden />
                  </Link>
                  <a href={REPO} className="sp-btn sp-btn-ghost">
                    Source <ArrowUpRight className="arrow" aria-hidden />
                  </a>
                </div>
              </div>
              <div className="sp-roles">
                {roles.map((r) => (
                  <div className="sp-role" key={r.name}>
                    <h3>{r.name}</h3>
                    <p>{r.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="sp-sec">
          <div className="sp-wrap-wide">
            <div className="sp-sec-head" {...enter()}>
              <h2>Common questions</h2>
            </div>
            <div className="sp-faq">
              {faqs.map((f, i) => (
                <div key={f.q} {...enter(i % 2)}>
                  <h3>{f.q}</h3>
                  <p>{f.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="sp-foot">
        <div className="sp-wrap-wide">
          <div className="sp-foot-in">
            <div>
              <Link href="/" className="sp-foot-brand"><Logo size={20} />SupplySync</Link>
              <p className="sp-foot-tag">Your inventory, on autopilot.</p>
            </div>
            <div className="sp-foot-cols">
              <div>
                <h4>Page</h4>
                <ul>
                  <li><a href="#how-it-works">How it works</a></li>
                  <li><a href="#try-it">Try it</a></li>
                  <li><a href="#faq">FAQ</a></li>
                </ul>
              </div>
              <div>
                <h4>Theme</h4>
                <div className="sp-theme">
                  <a href="/" aria-current={!charcoal}>Ember</a>
                  <a href="/?theme=charcoal" aria-current={charcoal}>Charcoal</a>
                </div>
              </div>
              <div>
                <h4>Project</h4>
                <ul>
                  <li><Link href="/login">Sign in</Link></li>
                  <li><a href={REPO}>GitHub</a></li>
                </ul>
              </div>
            </div>
          </div>
          <p className="sp-foot-base">© 2026 SupplySync</p>
        </div>
      </footer>
    </div>
  );
}
