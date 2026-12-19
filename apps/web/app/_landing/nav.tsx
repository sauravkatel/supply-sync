"use client";

import { Logo } from "@repo/ui/icon";
import { ArrowUpRight } from "@phosphor-icons/react";
import Link from "next/link";
import { useEffect, useState } from "react";

const links = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#try-it", label: "Try it" },
  { href: "#faq", label: "FAQ" },
];

/** Floating glass pill: turns light after the hero, tucks away while scrolling down. */
export function Nav() {
  const [tucked, setTucked] = useState(false);
  const [light, setLight] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const hero = document.querySelector<HTMLElement>(".sp-hero-top");
    const run = () => {
      raf = 0;
      const y = window.scrollY;
      setLight(y > (hero ? hero.offsetHeight * 0.62 : 520));
      if (y > last + 6 && y > 320) {
        setTucked(true);
        setOpen(false);
      } else if (y < last - 6 || y < 80) {
        setTucked(false);
      }
      last = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(run);
    };
    run();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <nav aria-label="Main" className={`sp-nav${light ? " on-light" : ""}`} data-tucked={tucked}>
      <Link className="sp-nav-logo" href="/" aria-label="SupplySync home">
        <Logo size={20} />
        SupplySync
      </Link>
      <div className="sp-nav-links">
        {links.map((l) => (
          <a key={l.href} href={l.href}>{l.label}</a>
        ))}
      </div>
      <div className="sp-nav-end">
        <Link href="/login" className="sp-nav-cta">
          Sign in <ArrowUpRight aria-hidden />
        </Link>
        <button
          type="button"
          className="sp-nav-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="sp-nav-panel"
          onClick={() => setOpen((o) => !o)}
        >
          <span aria-hidden />
        </button>
      </div>
      <div id="sp-nav-panel" className="sp-nav-panel" data-open={open} inert={!open}>
        {links.map((l) => (
          <a key={l.href} href={l.href} onClick={() => setOpen(false)}>{l.label}</a>
        ))}
        <Link href="/login">Sign in <ArrowUpRight aria-hidden /></Link>
      </div>
    </nav>
  );
}
