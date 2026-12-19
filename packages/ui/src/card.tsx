import type { ReactNode } from "react";

export function Card({
  title,
  action,
  children,
  className = "",
  flush = false,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`ss-card ${className}`.trim()}>
      {title ? (
        <header className="ss-card__head">
          <h2 className="ss-card__title">{title}</h2>
          {action}
        </header>
      ) : null}
      {flush ? children : <div className="ss-card__body">{children}</div>}
    </section>
  );
}
