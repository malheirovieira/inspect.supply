import type { ReactNode } from "react";

// Cartão de lista da casca nova (redesign, Fase 3; protótipo Main.dc.html):
// UM cartão branco com a barra de filtros (ou a de seleção) em cima, a
// tabela/estado vazio no meio e o rodapé. Valores exatos em .shell-card.
export function DataCard({ label, toolbar, footer, children }: { label: string; toolbar?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={label} className="shell-card" data-data-card>
      {toolbar && <div className="shell-card__toolbar">{toolbar}</div>}
      {children}
      {footer && <div className="shell-card__footer">{footer}</div>}
    </section>
  );
}
