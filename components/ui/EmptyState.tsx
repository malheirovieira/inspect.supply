import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import type { ShellIcon } from "@/components/layout/shellIcons";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  variant = "card",
}: {
  icon?: LucideIcon | ShellIcon;
  title: string;
  description: string;
  // Opcional — quando ausente, o estado vazio fica só informativo (sem
  // botão nenhum), como antes.
  action?: ReactNode;
  // "inline" (casca nova, Fase 3): sem cartão próprio, dentro do DataCard,
  // com os valores do protótipo (.shell-empty); o ícone fica num quadrado
  // azul-claro e é opcional ("Nenhum resultado" não tem ícone).
  variant?: "card" | "inline";
}) {
  if (variant === "inline") {
    return (
      <div className="shell-empty" data-empty-state>
        {Icon && (
          <span className="shell-empty__icon">
            <Icon size={22} strokeWidth={1.7} aria-hidden />
          </span>
        )}
        <div className="shell-empty__title">{title}</div>
        <div className="shell-empty__text">{description}</div>
        {action}
      </div>
    );
  }
  return (
    <Card style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "56px 24px", textAlign: "center" }}>
      {Icon && (
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: "var(--radius-full)",
            color: "var(--text-muted)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon size={22} />
        </div>
      )}
      <div className="fin-heading" style={{ marginTop: 0 }}>
        {title}
      </div>
      <p style={{ color: "var(--text-muted)", fontSize: 13, maxWidth: 360, margin: 0 }}>{description}</p>
      {action}
    </Card>
  );
}
