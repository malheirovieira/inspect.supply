import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

// Alerta e Confirmação do redesign (seção 2.5): card BRANCO com borda
// colorida (sem fundo colorido), ícone e prefixo em negrito colorido —
// "Atenção:" / "Revise:" (danger) ou "Vaga criada." (success).
export function Alert({
  tone = "danger",
  prefix,
  children,
  role,
  className,
}: {
  tone?: "danger" | "success";
  prefix?: string;
  children: React.ReactNode;
  // "alert" só para erro de validação que acabou de aparecer.
  role?: "alert" | "status";
  className?: string;
}) {
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;
  return (
    <div className={cn("rx-alert", `rx-alert--${tone}`, className)} role={role} data-alert={tone}>
      <Icon aria-hidden size={18} className="rx-alert__icon" />
      <div>
        {prefix && <span className="rx-alert__prefix">{prefix} </span>}
        {children}
      </div>
    </div>
  );
}
