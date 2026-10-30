import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

// Padrão visual v2 (2026-10-10): primary/confirm/round-add em azul (--accent,
// a ação principal — um por área); secondary cinza sem borda;
// danger/destructive brancos com borda e texto vermelhos. Todos com raio de
// 10px e 42px de altura (size="sm": 34px, para tabelas e cards densos). Ver
// .fin-btn em app/globals.css — a fonte da verdade das cores é lá.
type Variant = "primary" | "secondary" | "confirm" | "danger" | "destructive" | "disabled" | "round-add" | "round-cancel" | "icon-cancel";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "md" | "sm" }) {
  return (
    <button
      className={cn(
        "fin-btn",
        variant === "primary" && "fin-btn--primary",
        variant === "secondary" && "fin-btn--secondary",
        variant === "confirm" && "fin-btn--confirm",
        variant === "danger" && "fin-btn--danger",
        variant === "destructive" && "fin-btn--destructive",
        variant === "disabled" && "fin-btn--disabled",
        variant === "round-add" && "fin-btn--round fin-btn--round-add",
        variant === "round-cancel" && "fin-btn--round fin-btn--round-cancel",
        variant === "icon-cancel" && "fin-btn--icon-cancel",
        size === "sm" && "fin-btn--sm",
        className
      )}
      disabled={variant === "disabled" || props.disabled}
      {...props}
    />
  );
}
