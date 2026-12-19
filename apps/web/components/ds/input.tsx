import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { Input as I } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select as S, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function Input({ label, hint, id, className, ...rest }: ComponentProps<typeof I> & { label?: string; hint?: string }) {
  const auto = useId();
  id ??= auto;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <I id={id} className={cn("h-10 rounded-lg border-0 bg-muted dark:bg-muted px-3.5 text-sm shadow-none ring-1 ring-inset ring-border placeholder:text-muted-foreground/60 focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-foreground/25", className)} {...rest} />
      {hint ? <span className="text-xs text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

export function Select({
  label,
  id,
  options,
  placeholder,
  className,
  ...rest
}: Omit<ComponentProps<typeof S>, "children"> & { label?: string; id?: string; options: { value: string; label: string }[]; placeholder?: string; className?: string }) {
  const auto = useId();
  id ??= auto;
  return (
    <div className="flex flex-col gap-1.5">
      {label ? <Label htmlFor={id}>{label}</Label> : null}
      <S {...rest}>
        <SelectTrigger id={id} className={cn("w-full data-[size=default]:h-10 rounded-lg border-0 bg-muted hover:bg-muted dark:bg-muted dark:hover:bg-muted focus-visible:border-transparent focus-visible:ring-0 focus-visible:bg-accent dark:focus-visible:bg-accent ring-1 ring-inset ring-border data-[state=open]:ring-1 data-[state=open]:ring-foreground/25", className)}>
          <SelectValue placeholder={placeholder ?? "Select"} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </S>
    </div>
  );
}
