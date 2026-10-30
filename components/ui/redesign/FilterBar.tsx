"use client";

import { useId, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { Input, Select } from "@/components/ui/Field";
import { SearchInput } from "@/components/ui/SearchInput";
import { useUrlFilters } from "@/components/ui/useUrlFilters";
import { ALL_VALUE } from "@/lib/list/gate";
import type { ConditionField } from "@/lib/list/conditions";
import { ListFilterDialog } from "./ListFilterDialog";
import { useFilterDraft } from "./filterDraft";

export type FilterBarOption = { value: string; label: string };
export type FilterBarSelect = {
  key: string; // parâmetro do endereço
  label: string; // rótulo visível acima do campo
  allLabel: string; // opção vazia ("Todos os setores")
  options: FilterBarOption[];
};
export type FilterBarMonth = { key: string; label: string; type: "month"; min?: string; max?: string };

type FilterBarProps = {
  // Nome da lista para leitores de tela ("Vagas").
  title?: string;
  searchPlaceholder: string;
  primary?: (FilterBarSelect | FilterBarMonth)[];
  // value "" = todos; a contagem vai entre parênteses.
  display: { key: string; options: (FilterBarOption & { count?: number })[] };
  more?: FilterBarSelect[];
  // A primeira opção é a ordem padrão (value "").
  sort?: { key: string; options: FilterBarOption[] };
  // Campos das condições do modal do funil (?f=campo~op~valor).
  fields?: ConditionField[];
  // Chave da tela nos filtros salvos (lib/list/savedFilters.ts).
  screen?: string;
  clearHref?: string;
  resetPage?: boolean;
  gate?: boolean;
  // Sem busca (telas em que o texto não filtra nada).
  search?: boolean;
};

// Barra de filtros do padrão visual v2 (seção 2.6): Pesquisar → filtros
// principais → "Exibir" (um select com a contagem entre parênteses, no
// lugar da fileira de botões) → "Mais filtros" → (espaço) → Ordenar. Os
// filtros secundários ficam atrás de "Mais filtros" e continuam valendo com
// o painel fechado — o botão mostra quantos estão ativos. Tudo no endereço
// (useUrlFilters).
// gate = lista padronizada da casca nova (2026-10-28): a barra é SEMPRE
// Pesquisar · Ordenar · Exibir · funil · X · lupa (StandardFilterBar); os
// filtros principais, "Mais filtros" e o Campo + Contém vão para a linha do
// funil. Nada é consultado até a lupa.
export function FilterBar(props: FilterBarProps) {
  if (props.gate) return <StandardFilterBar {...props} />;
  const { searchPlaceholder, primary = [], display, more = [], sort, clearHref, resetPage = false, search = true } = props;
  return <ClassicFilterBar searchPlaceholder={searchPlaceholder} primary={primary} display={display} more={more} sort={sort} clearHref={clearHref} resetPage={resetPage} search={search} />;
}

function FilterSelect({ filter, getParam, setParam }: { filter: FilterBarSelect; getParam: (key: string) => string; setParam: (key: string, value: string) => void }) {
  return (
    <label className="fin-field-label rx-filterbar__field">
      <span>{filter.label}</span>
      <Select value={getParam(filter.key)} onChange={(e) => setParam(filter.key, e.target.value)} data-filter-select={filter.key}>
        <option value="">{filter.allLabel}</option>
        {filter.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    </label>
  );
}

function PrimaryField({ filter, getParam, setParam }: { filter: FilterBarSelect | FilterBarMonth; getParam: (key: string) => string; setParam: (key: string, value: string) => void }) {
  return "type" in filter ? (
    <label className="fin-field-label rx-filterbar__field">
      <span>{filter.label}</span>
      <Input type="month" value={getParam(filter.key)} min={filter.min} max={filter.max} onChange={(event) => setParam(filter.key, event.target.value)} data-filter-month={filter.key} />
    </label>
  ) : (
    <FilterSelect filter={filter} getParam={getParam} setParam={setParam} />
  );
}

function SortField({ sort, getParam, setParam }: { sort: NonNullable<FilterBarProps["sort"]>; getParam: (key: string) => string; setParam: (key: string, value: string) => void }) {
  return (
    <label className="fin-field-label rx-filterbar__field">
      <span>Ordenar</span>
      <Select value={getParam(sort.key)} onChange={(e) => setParam(sort.key, e.target.value)} data-sort-select>
        {sort.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    </label>
  );
}

function StandardFilterBar({ title = "Lista", searchPlaceholder, primary = [], display, more = [], sort, fields = [], screen, resetPage = false, search = true }: FilterBarProps) {
  // Exibir começa em "Todos" (ou na primeira opção): a lupa já traz dados.
  const displayValue = (value: string) => value || ALL_VALUE;
  const defaultDisplay = display.options.find((o) => !o.value || o.value === ALL_VALUE)?.value ?? display.options[0]?.value ?? "";
  const presets = [...primary, ...more];

  return (
    <ListFilterDialog
      title={title}
      defaults={{ [display.key]: displayValue(defaultDisplay) }}
      modal={{
        screen,
        fields,
        presetKeys: presets.map((f) => f.key),
        presets: presets.length ? <StandardExtras primary={primary} more={more} resetPage={resetPage} /> : undefined,
      }}
    >
      <StandardFields searchPlaceholder={searchPlaceholder} display={display} sort={sort} resetPage={resetPage} search={search} displayValue={displayValue} />
    </ListFilterDialog>
  );
}

function StandardFields({ searchPlaceholder, display, sort, resetPage, search, displayValue }: Pick<FilterBarProps, "searchPlaceholder" | "display" | "sort" | "resetPage" | "search"> & { displayValue: (value: string) => string }) {
  const { query, setQuery, getParam, setParam } = useUrlFilters({ resetPage });
  return (
    <div className="rx-filterbar" data-filter-bar data-gate>
      {search && (
        <div className="fin-field-label rx-filterbar__search">
          <span aria-hidden="true">Pesquisar</span>
          <SearchInput value={query} onChange={setQuery} placeholder={searchPlaceholder} width="100%" inputProps={{ "aria-label": `Pesquisar: ${searchPlaceholder}` }} />
        </div>
      )}
      {sort && <SortField sort={sort} getParam={getParam} setParam={setParam} />}
      <label className="fin-field-label rx-filterbar__field">
        <span>Exibir</span>
        <Select value={getParam(display.key)} onChange={(e) => setParam(display.key, e.target.value)} data-display-select>
          {display.options.map((opt) => (
            <option key={opt.value || ALL_VALUE} value={displayValue(opt.value)}>
              {opt.label}
              {opt.count != null && ` (${opt.count})`}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}

// Filtros prontos da tela, dentro do modal do funil (escrevem na cópia dele).
function StandardExtras({ primary = [], more = [], resetPage }: Pick<FilterBarProps, "primary" | "more" | "resetPage">) {
  const { getParam, setParam } = useUrlFilters({ resetPage });
  return (
    <>
      {primary.map((filter) => <PrimaryField key={filter.key} filter={filter} getParam={getParam} setParam={setParam} />)}
      {more.map((filter) => <FilterSelect key={filter.key} filter={filter} getParam={getParam} setParam={setParam} />)}
    </>
  );
}

// Chave redesignShell desligada: a barra de sempre.
function ClassicFilterBar({
  searchPlaceholder,
  primary,
  display,
  more,
  sort,
  clearHref,
  resetPage,
  search,
}: Required<Pick<FilterBarProps, "searchPlaceholder" | "primary" | "display" | "more" | "resetPage" | "search">> & Pick<FilterBarProps, "sort" | "clearHref">) {
  const { query, setQuery, getParam, setParam } = useUrlFilters({ resetPage });
  const draft = useFilterDraft();
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const activeMore = more.filter((f) => getParam(f.key)).length;

  return (
    <div className="rx-filterbar" data-filter-bar>
      {search && <div className="fin-field-label rx-filterbar__search">
        <span aria-hidden="true">Pesquisar</span>
        <SearchInput value={query} onChange={setQuery} placeholder={searchPlaceholder} width="100%" inputProps={{ "aria-label": `Pesquisar: ${searchPlaceholder}` }} />
      </div>}

      {primary.map((filter) => <PrimaryField key={filter.key} filter={filter} getParam={getParam} setParam={setParam} />)}

      <label className="fin-field-label rx-filterbar__field">
        <span>Exibir</span>
        <Select value={getParam(display.key)} onChange={(e) => setParam(display.key, e.target.value)} data-display-select>
          {display.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}{opt.count != null && ` (${opt.count})`}
            </option>
          ))}
        </Select>
      </label>

      {clearHref && (draft ? <button type="button" className="fin-btn fin-btn--secondary" onClick={() => [...draft.params.keys()].forEach((key) => draft.setParam(key, ""))}>Limpar filtros</button> : <Link href={clearHref} onClick={() => setQuery("")} className="fin-btn fin-btn--secondary">Limpar filtros</Link>)}

      {more.length > 0 && (
        <>
          <button
            type="button"
            className="fin-btn fin-btn--secondary"
            aria-expanded={moreOpen}
            aria-controls={moreId}
            onClick={() => setMoreOpen((open) => !open)}
            data-more-filters
          >
            <SlidersHorizontal aria-hidden size={15} />
            {moreOpen ? "Menos filtros" : "Mais filtros"}
            {activeMore > 0 && ` (${activeMore})`}
          </button>
          <div id={moreId} className="contents">
            {moreOpen && more.map((filter) => <FilterSelect key={filter.key} filter={filter} getParam={getParam} setParam={setParam} />)}
          </div>
        </>
      )}

      {sort && (
        <>
          <span aria-hidden="true" className="rx-filterbar__spacer" />
          <SortField sort={sort} getParam={getParam} setParam={setParam} />
        </>
      )}
    </div>
  );
}
