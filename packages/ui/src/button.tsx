import type { ButtonHTMLAttributes } from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "md" | "sm";
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  const cls = `ss-btn ss-btn--${variant}${size === "sm" ? " ss-btn--sm" : ""} ${className}`;
  return <button type={type} className={cls.trim()} {...rest} />;
}
