import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card as C, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function Card({ title, description, action, children, className, flush = false }: { title?: string; description?: string; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <C className={cn("gap-4 shadow-none", className)}>
      {title ? (
        <CardHeader>
          <CardTitle className="text-sm font-medium">{title}</CardTitle>
          {description ? <CardDescription>{description}</CardDescription> : null}
          {action ? <CardAction>{action}</CardAction> : null}
        </CardHeader>
      ) : null}
      <CardContent className={flush ? "px-0" : undefined}>{children}</CardContent>
    </C>
  );
}
