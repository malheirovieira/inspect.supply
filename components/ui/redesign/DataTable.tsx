"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowDownIcon, ChevronDownIcon, ChevronRightIcon } from "@/components/layout/shellIcons";
import { cn } from "@/lib/utils";

// Tabela de lista da casca nova (redesign, Fase 3; protótipo Main.dc.html):
// grade com papéis de tabela (role=table/row/columnheader/cell), ordenação
// pelo cabeçalho (aria-sort), grupos recolhíveis, densidade e linha que é um
// LINK de verdade (a coluna principal leva o <a>; ::after cobre a linha toda
// — Enter, Ctrl+clique e as abas funcionam). As ações da linha ficam por
// cima do link. Seleção pronta e DESLIGADA nesta fase: sem `selection`, não
// há caixas de seleção (entra com a primeira ação em massa real, junto com
// o BulkActionBar).

export type DataColumn<T> = {
  key: string;
  label: string;
  // Largura na grade (ex.: "88px", "minmax(240px,2.2fr)").
  width: string;
  align?: "start" | "end";
  // Chave de ordenação; sem ela, o cabeçalho não ordena.
  sortKey?: string;
  render: (row: T) => ReactNode;
};

export type DataGroup<T> = { id: string; label: string; count: number; rows: T[] };

export type DataSelection = {
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], select: boolean) => void;
};

export type DataSort = { key: string; dir: "asc" | "desc" };

export function DataTable<T>({
  label,
  columns,
  rows,
  groups,
  rowKey,
  rowHref,
  rowLabel,
  linkColumn,
  sort,
  onSort,
  density = "comfortable",
  rowActions,
  actionsWidth = "52px",
  selection,
  minWidth,
  busy = false,
}: {
  label: string;
  columns: DataColumn<T>[];
  rows: T[];
  // Com grupos, as linhas vêm deles (rows é ignorado).
  groups?: DataGroup<T>[] | null;
  rowKey: (row: T) => string;
  rowHref: (row: T) => string;
  rowLabel: (row: T) => string;
  // Coluna que leva o link da linha.
  linkColumn: string;
  sort?: DataSort;
  onSort?: (key: string) => void;
  density?: "comfortable" | "compact";
  rowActions?: (row: T) => ReactNode;
  actionsWidth?: string;
  selection?: DataSelection;
  minWidth: number;
  busy?: boolean;
}) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const grid = [selection ? "44px" : null, ...columns.map((c) => c.width), actionsWidth].filter(Boolean).join(" ");
  const span = columns.length + 1 + (selection ? 1 : 0);
  const visibleIds = (groups ? groups.flatMap((g) => (collapsed.has(g.id) ? [] : g.rows)) : rows).map(rowKey);
  const allChecked = Boolean(selection) && visibleIds.length > 0 && visibleIds.every((id) => selection!.selected.has(id));

  const renderRow = (row: T) => {
    const id = rowKey(row);
    const checked = selection?.selected.has(id) ?? false;
    return (
      <div key={id} role="row" className="shell-dt__row" data-selected={checked || undefined} style={{ gridTemplateColumns: grid }} data-row-id={id}>
        {selection && (
          <span role="cell" className="shell-dt__check">
            <input type="checkbox" checked={checked} onChange={() => selection.onToggle(id)} aria-label={`Selecionar ${rowLabel(row)}`} />
          </span>
        )}
        {columns.map((col) => (
          <span key={col.key} role="cell" className={cn("shell-dt__cell", col.align === "end" && "shell-dt__cell--end")}>
            {col.key === linkColumn ? (
              <Link href={rowHref(row)} className="shell-dt__link" aria-label={`Abrir ficha de ${rowLabel(row)}`}>
                {col.render(row)}
              </Link>
            ) : (
              col.render(row)
            )}
          </span>
        ))}
        <span role="cell" className="shell-dt__actions">
          {rowActions?.(row)}
          <span className="shell-dt__open" aria-hidden="true">
            <ChevronRightIcon size={16} strokeWidth={1.8} />
          </span>
        </span>
      </div>
    );
  };

  return (
    <div className="shell-dt__scroll" tabIndex={0} role="region" aria-label={`Tabela: ${label}`}>
      <div role="table" aria-label={label} aria-busy={busy || undefined} className="shell-dt" data-density={density} style={{ minWidth }}>
        <div role="rowgroup">
          <div role="row" className="shell-dt__head" style={{ gridTemplateColumns: grid }}>
            {selection && (
              <span role="columnheader" className="shell-dt__check">
                <input
                  type="checkbox"
                  checked={allChecked}
                  onChange={() => selection.onToggleAll(visibleIds, !allChecked)}
                  aria-label={`Selecionar todos os ${label.toLowerCase()} exibidos`}
                />
              </span>
            )}
            {columns.map((col) => {
              const active = sort?.key === col.sortKey && Boolean(col.sortKey);
              const ariaSort = !col.sortKey ? undefined : active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none";
              return (
                <span key={col.key} role="columnheader" aria-sort={ariaSort} className={cn("shell-dt__th-cell", col.align === "end" && "shell-dt__cell--end")}>
                  {col.sortKey && onSort ? (
                    <button type="button" className="shell-dt__th" data-active={active || undefined} onClick={() => onSort(col.sortKey!)} data-sort-key={col.sortKey}>
                      {col.label}
                      <span className="shell-dt__arrow" data-dir={active ? sort!.dir : undefined} aria-hidden="true">
                        <ArrowDownIcon size={11} strokeWidth={2.5} />
                      </span>
                    </button>
                  ) : (
                    <span className="shell-dt__th">{col.label}</span>
                  )}
                </span>
              );
            })}
            <span role="columnheader" className="shell-dt__th-cell">
              <span className="sr-only">Ações</span>
            </span>
          </div>
        </div>

        {groups ? (
          groups.map((g) => {
            const open = !collapsed.has(g.id);
            return (
              <div key={g.id} role="rowgroup" data-group={g.id}>
                <div role="row" className="shell-dt__group-row">
                  <span role="cell" aria-colspan={span} className="shell-dt__group-cell">
                    <button
                      type="button"
                      className="shell-dt__group"
                      aria-expanded={open}
                      onClick={() =>
                        setCollapsed((prev) => {
                          const next = new Set(prev);
                          if (open) next.add(g.id);
                          else next.delete(g.id);
                          return next;
                        })
                      }
                    >
                      <span className="shell-dt__group-chevron" data-open={open || undefined}>
                        <ChevronDownIcon size={14} strokeWidth={2} />
                      </span>
                      {g.label}
                      <span className="shell-dt__group-count">{g.count}</span>
                    </button>
                  </span>
                </div>
                {open && g.rows.map(renderRow)}
              </div>
            );
          })
        ) : (
          <div role="rowgroup">{rows.map(renderRow)}</div>
        )}
      </div>
    </div>
  );
}

// Rodapé com "Mostrando 1–50 de N" e a navegação entre páginas.
export function DataTableFooter({
  from,
  to,
  total,
  page,
  pages,
  noun,
  onPage,
}: {
  from: number;
  to: number;
  total: number;
  page: number;
  pages: number;
  noun: string;
  onPage: (page: number) => void;
}) {
  return (
    <div className="shell-dt-footer" data-table-footer>
      <span aria-live="polite">
        Mostrando {from}–{to} de {total} {noun}
      </span>
      {pages > 1 && (
        <nav aria-label="Paginação" className="shell-dt-footer__nav">
          <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" disabled={page <= 1} onClick={() => onPage(page - 1)} data-page-prev>
            Anterior
          </button>
          <span className="shell-dt-footer__page">
            Página {page} de {pages}
          </span>
          <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" disabled={page >= pages} onClick={() => onPage(page + 1)} data-page-next>
            Próxima
          </button>
        </nav>
      )}
    </div>
  );
}
