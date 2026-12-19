import type { ComponentProps } from "react";
import { Button as B } from "@/components/ui/button";

const map = { primary: "default", secondary: "secondary", danger: "destructive", ghost: "ghost" } as const;

export function Button({
  variant = "primary",
  size = "md",
  type = "button",
  ...p
}: Omit<ComponentProps<typeof B>, "variant" | "size"> & { variant?: keyof typeof map; size?: "md" | "sm" }) {
  return <B type={type} variant={map[variant]} size={size === "sm" ? "sm" : "default"} {...p} />;
}
