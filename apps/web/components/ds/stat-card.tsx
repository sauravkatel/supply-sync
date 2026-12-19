import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type Stat = { label: string; value: string; alert?: boolean; hint?: string };

export function StatStrip({ items }: { items: Stat[] }) {
  return (
    <Card>
      <CardContent className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-2">
            <span className="text-sm text-muted-foreground">{s.label}</span>
            <span className={cn("text-3xl leading-none font-semibold tracking-tight whitespace-nowrap tabular-nums", s.alert && "text-destructive")}>{s.value}</span>
            {s.hint ? <span className="text-xs text-muted-foreground">{s.hint}</span> : null}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
