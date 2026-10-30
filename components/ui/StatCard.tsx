import { ArrowUp, ArrowDown, Minus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Trend = { direction: "up" | "down" | "neutral"; label: string };

function TrendText({ trend }: { trend: Trend }) {
  const Icon = trend.direction === "up" ? ArrowUp : trend.direction === "down" ? ArrowDown : Minus;
  return (
    <span
      className="inline-flex items-center gap-0.5 text-xs font-medium"
      style={{ color: trend.direction === "up" ? "var(--rx-success)" : "var(--secondary-label)" }}
    >
      <Icon size={12} />
      {trend.label}
    </span>
  );
}

// Card de indicador — padrão do redesign em todo o sistema (2026-10-08):
// ícone em quadrado cinza, rótulo em caixa alta cinza, valor grande e
// subtexto (mesmo formato dos indicadores do Dashboard do Recrutamento,
// classes .rx-kpi). `selected` = borda azul (azul = seleção), sem fundo
// cheio. `lift` mantido por compatibilidade (o hover agora é sempre leve).
export function StatCard({
  label,
  value,
  meta,
  icon: Icon,
  trend,
  selected,
}: {
  label: string;
  value: string;
  meta?: string;
  icon?: LucideIcon;
  trend?: Trend;
  selected?: boolean;
  lift?: boolean;
}) {
  return (
    <div className={cn("rx-kpi flex-1", selected && "rx-kpi--selected")} data-stat-card={label}>
      {(Icon || trend) && (
        <div className="flex items-center justify-between gap-2">
          {Icon ? (
            <span className="rx-kpi__icon" aria-hidden>
              <Icon size={18} />
            </span>
          ) : (
            <span />
          )}
          {trend && <TrendText trend={trend} />}
        </div>
      )}
      <span className="rx-kpi__label">{label}</span>
      <span className="rx-kpi__value">{value}</span>
      {meta && <span className="rx-kpi__sub">{meta}</span>}
    </div>
  );
}
