// Cabeçalho de seção de card do redesign (seção 2.3): título em caixa alta
// CINZA (nunca a cor dos botões) + subtítulo opcional.
export function CardSectionHeader({ title, subtitle, actions }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="rx-section-title">{title}</h2>
        {subtitle && <p className="rx-section-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
