"use client";

import { useCallback, useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CloseIcon, FunnelIcon, SearchIcon } from "@/components/layout/shellIcons";
import { Select } from "@/components/ui/Field";
import { SearchInput } from "@/components/ui/SearchInput";
import { clearedListParams, funnelFilterCount } from "@/lib/list/conditions";
import { ListFilterModal, type ListFilterModalConfig } from "./ListFilterModal";

import { FilterDraftContext, useFilterDraft } from "./filterDraft";

export { FilterDraftContext, useFilterDraft };

// Barra padrão das listas da casca nova (pedido de 2026-10-28): os campos
// (Pesquisar · Ordenar · Exibir) ficam sempre visíveis e nada é consultado
// até a lupa (ou Enter). Depois do Exibir: funil (abre o modal do filtro
// personalizado, ListFilterModal) · X (limpa todos os filtros e volta à lista
// sem dados) · lupa (aplica). `defaults` preenche o rascunho quando o endereço não traz a chave
// (ex.: Exibir = Todos), sem consultar nada.
export function ListFilterDialog({ title, children, modal, onApply, initialParams, defaults }: {
  title: string; children: ReactNode;
  modal?: ListFilterModalConfig;
  onApply?: (params: URLSearchParams) => void; initialParams?: string;
  defaults?: Record<string, string>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const initial = useCallback(() => {
    const params = new URLSearchParams(initialParams ?? search);
    for (const [key, value] of Object.entries(defaults ?? {})) if (!params.get(key) && value) params.set(key, value);
    return params;
  }, [initialParams, search, defaults]);
  const [params, setParams] = useState(initial);
  const [modalOpen, setModalOpen] = useState(false);
  // O endereço mudou por fora (link "Limpar filtros", Voltar): o rascunho
  // acompanha o que está aplicado. `initial` muda junto com o endereço.
  useEffect(() => { setParams(initial()); }, [initialParams, search]); // eslint-disable-line react-hooks/exhaustive-deps
  const setParam = useCallback((key: string, value: string, resetPage = false) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (resetPage) { next.delete("page"); next.delete("pagina"); }
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }), []);
  const draft = useMemo(() => ({ params, setParam }), [params, setParam]);
  const applyParams = (next: URLSearchParams) => {
    if (onApply) onApply(next);
    else router.push(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
  };
  // X = limpar filtros (pedido de 2026-10-28): tira pesquisa, ordem, Exibir e
  // funil e volta à lista sem dados ("Filtre para ver os dados").
  const clearAll = () => {
    const cleared = clearedListParams(initialParams ?? search);
    const nextDraft = new URLSearchParams(cleared);
    for (const [key, value] of Object.entries(defaults ?? {})) if (value) nextDraft.set(key, value);
    setParams(nextDraft);
    applyParams(cleared);
  };
  // Filtros do funil já aplicados (ponto no ícone).
  const applied = new URLSearchParams(initialParams ?? search);
  const activeCount = modal ? funnelFilterCount(applied, modal.presetKeys ?? [], modal.fields) : 0;
  // Enter num campo de texto da barra aplica, como a lupa (o modal tem o seu).
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("[data-filter-modal]")) return;
    if (event.key === "Enter" && target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
      event.preventDefault();
      applyParams(params);
    }
  };
  return (
    <div className="shell-list-filter-anchor" role="search" aria-label={`Pesquisa e filtros: ${title}`} data-list-filter data-unsaved-ignore onKeyDown={onKeyDown}>
      <FilterDraftContext.Provider value={draft}>
        <div className="shell-list-filter__inline">
          <div className="shell-list-filter__fields">{children}</div>
          <div className="shell-list-filter__footer">
            {modal && (
              <button
                type="button"
                className="shell-btn shell-btn--outline shell-btn--sm shell-list-filter__funnel"
                aria-label={`Filtro personalizado${activeCount ? ` (${activeCount} ativo${activeCount === 1 ? "" : "s"})` : ""}`}
                title="Filtro personalizado"
                aria-haspopup="dialog"
                aria-expanded={modalOpen}
                onClick={() => setModalOpen(true)}
                data-custom-filter
              >
                <FunnelIcon size={17} />
                {activeCount > 0 && <span className="shell-list-filter__dot" aria-hidden="true" />}
              </button>
            )}
            <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" aria-label="Limpar filtros" title="Limpar filtros" onClick={clearAll} data-clear-list-filter><CloseIcon size={16} /></button>
            <button type="button" className="shell-btn shell-btn--primary shell-btn--sm" aria-label="Pesquisar" title="Pesquisar" onClick={() => applyParams(params)} data-apply-list-filter><SearchIcon size={17} /></button>
          </div>
        </div>
      </FilterDraftContext.Provider>
      {modal && (
        <ListFilterModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          draft={params}
          config={modal}
          // Sem nenhum filtro no funil depois de Limpar/lixeira: lista sem filtro.
          onApply={(next) => {
            if (funnelFilterCount(next, modal.presetKeys ?? [], modal.fields) === 0) return clearAll();
            setParams(next);
            applyParams(next);
          }}
        />
      )}
    </div>
  );
}

// Campo avulso da barra (mesmo visual do FilterBar): sem `children` = busca.
export function ListFilterField({ name, label, children, placeholder }: { name: string; label: string; children?: ReactNode; placeholder?: string }) {
  const draft = useFilterDraft();
  if (!draft) return null;
  const value = draft.params.get(name) ?? "";
  if (!children) {
    return (
      <div className="fin-field-label rx-filterbar__search">
        <span aria-hidden="true">{label}</span>
        <SearchInput value={value} onChange={(next) => draft.setParam(name, next, true)} placeholder={placeholder ?? ""} width="100%" inputProps={{ "aria-label": `${label}: ${placeholder ?? ""}` }} />
      </div>
    );
  }
  return (
    <label className="fin-field-label rx-filterbar__field">
      <span>{label}</span>
      <Select value={value} onChange={(event) => draft.setParam(name, event.target.value, true)} data-filter-select={name}>{children}</Select>
    </label>
  );
}
