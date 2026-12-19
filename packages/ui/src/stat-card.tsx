import type { ReactNode } from "react";

export function StatCard({
  icon,
  label,
  value,
  delta,
  trend,
}: {
  icon?: ReactNode;
  label: string;
  value: string;
  delta?: string;
  trend?: "up" | "down";
}) {
  return (
    <div className="ss-card ss-stat">
      <div className="ss-stat__top">
        <span className="ss-stat__label">{label}</span>
        {icon ? <span className="ss-stat__icon">{icon}</span> : null}
      </div>
      <span className="ss-stat__value">{value}</span>
      {delta ? (
        <span className={`ss-stat__delta${trend ? ` ss-stat__delta--${trend}` : ""}`}>{delta}</span>
      ) : null}
    </div>
  );
}
