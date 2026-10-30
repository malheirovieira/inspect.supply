import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Aviso dentro de um painel — padrão do redesign em todo o sistema
// (2026-10-08): card BRANCO com borda e ícone na cor do status (sem fundo
// colorido); o texto fica na cor normal, legível. Mesmo visual do Alert do
// redesign (components/ui/redesign/Alert.tsx).
const TONES = {
  attention: { icon: AlertTriangle, className: "border-[var(--orange-border)]", iconClass: "text-[var(--orange-text)]" },
  info: { icon: Info, className: "border-[var(--rx-selected-border)]", iconClass: "text-[var(--rx-selected-text)]" },
  success: { icon: CheckCircle2, className: "border-[var(--rx-success-border)]", iconClass: "text-[var(--rx-success)]" },
  danger: { icon: XCircle, className: "border-[var(--rx-danger-border)]", iconClass: "text-[var(--rx-danger)]" },
} as const;

export function Notice({ tone = "attention", children, className }: { tone?: keyof typeof TONES; children: ReactNode; className?: string }) {
  const { icon: Icon, className: toneClass, iconClass } = TONES[tone];
  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border bg-[var(--surface)] px-3.5 py-3 text-sm text-label", toneClass, className)} data-notice={tone}>
      <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", iconClass)} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
