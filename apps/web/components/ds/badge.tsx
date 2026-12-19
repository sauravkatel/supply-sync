import type { ReactNode } from "react";
import { Badge as B } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "warn" | "bad" | "info" | "neutral";

const tones: Record<Tone, string> = {
  ok: "bg-foreground/10 text-foreground",
  warn: "bg-muted text-muted-foreground",
  info: "bg-muted text-foreground",
  neutral: "bg-muted text-muted-foreground",
  bad: "bg-destructive/15 text-destructive",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <B variant="secondary" className={cn("rounded-md border-transparent font-normal tabular-nums", tones[tone])}>
      {children}
    </B>
  );
}
