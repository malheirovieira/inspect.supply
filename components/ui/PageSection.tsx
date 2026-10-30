import type { ReactNode } from "react";

// Seção de página (docs/DESIGN_SYSTEM.md, seções 5.2 e 6): título de seção
// (20px/600) + descrição curta (14px, tom terciário), ações opcionais à
// direita, e o conteúdo 16px abaixo. Entre seções, a página usa 32px
// (`gap-8`). `id` serve de âncora (links do checklist, índice da página).
export function PageSection({
  id,
  title,
  description,
  actions,
  children,
}: {
  id?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex flex-col gap-4" style={id ? { scrollMarginTop: 80 } : undefined}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-xl font-semibold text-label">{title}</h2>
          {description && <p className="m-0 mt-1 max-w-3xl text-sm text-tertiary-label">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
