import type { ReactNode } from "react";
import { Logo } from "./icon";

export type NavItem = { href: string; label: string; icon?: ReactNode };

export function AppShell({
  nav,
  activeHref,
  footer,
  children,
}: {
  nav: NavItem[];
  activeHref: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="ss-root ss-shell">
      <aside className="ss-side">
        <div className="ss-brand">
          <Logo />
          SupplySync
        </div>
        <nav className="ss-nav" aria-label="Main">
          {nav.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="ss-nav__item"
              aria-current={n.href === activeHref ? "page" : undefined}
            >
              {n.icon}
              {n.label}
            </a>
          ))}
        </nav>
        {footer ? <div className="ss-side__foot">{footer}</div> : null}
      </aside>
      <main className="ss-main">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="ss-page-head">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
