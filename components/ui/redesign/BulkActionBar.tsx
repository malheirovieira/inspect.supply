"use client";

import type { ReactNode } from "react";

// Barra de seleção da casca nova (protótipo Main.dc.html): substitui a barra
// de filtros do DataCard quando há linhas marcadas — "N selecionado(s)" ·
// ações · Cancelar. PRONTA e DESLIGADA na Fase 3: colaboradores ainda não
// têm nenhuma ação em massa real (decisão 1 de 2026-10-23); entra com a
// primeira, passando `selection` ao DataTable e esta barra como toolbar.
// Só listar ações que existem — nada de botão sem função.
export function BulkActionBar({ count, onClear, children }: { count: number; onClear: () => void; children?: ReactNode }) {
  return (
    <div className="shell-bulkbar" role="region" aria-label="Ações para os selecionados" data-bulk-bar>
      <span className="shell-bulkbar__count" aria-live="polite">
        {count} selecionado(s)
      </span>
      <span className="shell-bulkbar__spacer" />
      {children}
      <button type="button" className="shell-bulkbar__cancel" onClick={onClear}>
        Cancelar
      </button>
    </div>
  );
}

// Botão de ação da barra de seleção (borda azul-clara, como no protótipo).
export function BulkActionButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="shell-bulkbar__action" onClick={onClick}>
      {children}
    </button>
  );
}
