"use client";

import { useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { CloseIcon } from "@/components/layout/shellIcons";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CONDITION_KEY, CONDITION_OPS, MAX_CONDITIONS, isComplete, needsValue, parseConditions, serializeCondition, type Condition, type ConditionField, type ConditionOp } from "@/lib/list/conditions";
import { deleteSavedFilter, listSavedFilters, saveFilter, type SavedFilter } from "@/app/actions/savedFilters";
import { FilterDraftContext } from "./filterDraft";

// Modal do funil (filtro personalizado, pedido de 2026-10-28): filtros
// prontos da tela no topo, condições Campo · Condição · Valor (todas juntas,
// "E") e filtros salvos com nome (migration 0071). Trabalha numa cópia do
// rascunho: Cancelar descarta; Aplicar devolve a cópia e já pesquisa.
export type ListFilterModalConfig = {
  // Chave da tela nos filtros salvos (lib/list/savedFilters.ts); sem ela, sem salvar.
  screen?: string;
  // Filtros prontos da tela (usam o rascunho do contexto, como no FilterBar).
  presets?: ReactNode;
  presetKeys?: string[];
  fields: ConditionField[];
};

const emptyCondition = (fields: ConditionField[]): Condition => ({ field: fields[0]?.value ?? "", op: "contem", value: "" });

export function ListFilterModal({
  open,
  onClose,
  draft,
  config,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  draft: URLSearchParams;
  config: ListFilterModalConfig;
  onApply: (params: URLSearchParams) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const confirmRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { fields, presetKeys = [], screen } = config;
  const allowed = useMemo(() => fields.map((f) => f.value), [fields]);
  const [local, setLocal] = useState(() => new URLSearchParams(draft));
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [saved, setSaved] = useState<SavedFilter[] | null>(null);
  const [savedError, setSavedError] = useState("");
  const [chosen, setChosen] = useState("");
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();

  // Ao abrir: cópia do rascunho e as condições dele (no mínimo uma linha).
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const copy = new URLSearchParams(draft);
      const parsed = parseConditions(copy, allowed);
      setLocal(copy);
      setConditions(parsed.length ? parsed : [emptyCondition(fields)]);
      setMessage("");
      setChosen("");
      dialog.showModal();
      if (screen) {
        start(async () => {
          const result = await listSavedFilters(screen);
          if ("error" in result) { setSaved(null); setSavedError(result.error); } else { setSaved(result.data); setSavedError(""); }
        });
      }
    }
    if (!open && dialog.open) dialog.close();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const localDraft = useMemo(() => ({
    params: local,
    setParam: (key: string, value: string, resetPage = false) => setLocal((prev) => {
      const next = new URLSearchParams(prev);
      if (resetPage) { next.delete("page"); next.delete("pagina"); }
      if (value) next.set(key, value); else next.delete(key);
      return next;
    }),
  }), [local]);

  // Cópia final: filtros da tela + condições completas (o par antigo sai).
  const result = () => {
    const next = new URLSearchParams(local);
    next.delete(CONDITION_KEY); next.delete("campo"); next.delete("valor");
    next.delete("page"); next.delete("pagina");
    for (const c of conditions.filter(isComplete).slice(0, MAX_CONDITIONS)) next.append(CONDITION_KEY, serializeCondition(c));
    return next;
  };

  const update = (i: number, patch: Partial<Condition>) => setConditions((list) => list.map((c, k) => (k === i ? { ...c, ...patch, ...(patch.field ? { value: "" } : {}) } : c)));
  const remove = (i: number) => setConditions((list) => (list.length > 1 ? list.filter((_, k) => k !== i) : [emptyCondition(fields)]));
  const clear = () => {
    setLocal((prev) => { const next = new URLSearchParams(prev); presetKeys.forEach((k) => next.delete(k)); return next; });
    setConditions([emptyCondition(fields)]);
    setChosen("");
  };

  const pickSaved = (id: string) => {
    setChosen(id);
    const item = saved?.find((s) => s.id === id);
    if (!item) return;
    const loaded = new URLSearchParams(item.params);
    const next = new URLSearchParams(local);
    for (const key of [...presetKeys, CONDITION_KEY, "ordem"]) next.delete(key);
    for (const [key, value] of loaded) if (key !== CONDITION_KEY) next.set(key, value);
    setLocal(next);
    const parsed = parseConditions(loaded, allowed);
    setConditions(parsed.length ? parsed : [emptyCondition(fields)]);
    setName(item.name);
    setMessage("");
  };

  const save = () => {
    if (!screen) return;
    start(async () => {
      const res = await saveFilter(screen, name, result().toString());
      if ("error" in res) { setMessage(res.error); return; }
      setSaved((list) => [...(list ?? []).filter((s) => s.id !== res.data.id), res.data].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")));
      setChosen(res.data.id);
      setMessage(`Filtro "${res.data.name}" salvo.`);
    });
  };

  const removeSaved = () => {
    const id = chosen;
    start(async () => {
      const res = await deleteSavedFilter(id);
      if ("error" in res) { setMessage(res.error); return; }
      setSaved((list) => (list ?? []).filter((s) => s.id !== id));
      setChosen("");
      setMessage("Filtro salvo excluído.");
    });
  };

  const fieldOf = (value: string) => fields.find((f) => f.value === value);

  return (
    <dialog
      ref={ref}
      className="fin-dialog shell-filter-modal"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      data-unsaved-ignore
      data-filter-modal
    >
      <FilterDraftContext.Provider value={localDraft}>
        <div className="shell-filter-modal__head">
          <h2 id={titleId} className="shell-filter-modal__title">Filtro personalizado</h2>
          <button type="button" className="shell-btn shell-btn--outline shell-btn--sm shell-filter-modal__close" aria-label="Fechar" onClick={() => ref.current?.close()}>
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="shell-filter-modal__body">
          {screen && (
            <section className="shell-filter-modal__section" aria-label="Filtros salvos">
              <h3 className="shell-filter-modal__label">Filtros salvos</h3>
              {savedError ? (
                <p className="shell-filter-modal__hint">{savedError}</p>
              ) : (
                <div className="shell-filter-modal__row">
                  <select className="fin-input" value={chosen} onChange={(e) => pickSaved(e.target.value)} aria-label="Usar um filtro salvo" disabled={!saved} data-saved-select>
                    <option value="">{saved?.length ? "Usar um filtro salvo" : saved ? "Nenhum filtro salvo" : "Carregando…"}</option>
                    {saved?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  {chosen && (
                    <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" aria-label="Excluir filtro salvo" title="Excluir filtro salvo" disabled={pending} onClick={() => confirmRef.current?.showModal()}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {config.presets && (
            <section className="shell-filter-modal__section" aria-label="Filtros da tela">
              <h3 className="shell-filter-modal__label">Filtros da tela</h3>
              <div className="shell-filter-modal__presets">{config.presets}</div>
            </section>
          )}

          {fields.length > 0 && (
            <section className="shell-filter-modal__section" aria-label="Condições">
              <h3 className="shell-filter-modal__label">Condições <span className="shell-filter-modal__hint">— todas valem juntas</span></h3>
              <ul className="shell-filter-modal__conditions">
                {conditions.map((c, i) => {
                  const field = fieldOf(c.field);
                  return (
                    <li key={i} className="shell-filter-modal__condition" data-condition-row>
                      <select className="fin-input" aria-label={`Campo da condição ${i + 1}`} value={c.field} onChange={(e) => update(i, { field: e.target.value })} data-condition-field>
                        {fields.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                      </select>
                      <select className="fin-input" aria-label={`Condição ${i + 1}`} value={c.op} onChange={(e) => update(i, { op: e.target.value as ConditionOp })} data-condition-op>
                        {CONDITION_OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                      {needsValue(c.op) ? (
                        field?.options ? (
                          <select className="fin-input" aria-label={`Valor da condição ${i + 1}`} value={c.value} onChange={(e) => update(i, { value: e.target.value })} data-condition-value>
                            <option value="">Selecione</option>
                            {field.options.map((o) => <option key={o.value} value={o.label}>{o.label}</option>)}
                          </select>
                        ) : (
                          <input className="fin-input" type="search" aria-label={`Valor da condição ${i + 1}`} placeholder="Valor" maxLength={100} value={c.value} onChange={(e) => update(i, { value: e.target.value })} data-condition-value />
                        )
                      ) : (
                        <span aria-hidden="true" />
                      )}
                      <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" aria-label={`Remover condição ${i + 1}`} title="Remover condição" onClick={() => remove(i)}>
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {conditions.length < MAX_CONDITIONS && (
                <button type="button" className="shell-filter-modal__add" onClick={() => setConditions((list) => [...list, emptyCondition(fields)])} data-add-condition>
                  <Plus size={15} aria-hidden="true" /> Adicionar condição
                </button>
              )}
            </section>
          )}

          {screen && !savedError && (
            <section className="shell-filter-modal__section" aria-label="Salvar filtro">
              <h3 className="shell-filter-modal__label">Salvar este filtro</h3>
              <div className="shell-filter-modal__row">
                <input className="fin-input" type="text" placeholder="Nome do filtro" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do filtro" data-saved-name />
                <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" disabled={pending || !name.trim()} onClick={save} data-save-filter>
                  Salvar
                </button>
              </div>
            </section>
          )}
          {message && <p className="shell-filter-modal__hint" role="status">{message}</p>}
        </div>

        <div className="shell-filter-modal__foot">
          <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" onClick={clear} data-clear-modal>Limpar</button>
          <span className="shell-toolbar__spacer" />
          <button type="button" className="shell-btn shell-btn--outline shell-btn--sm" onClick={() => ref.current?.close()}>Cancelar</button>
          <button type="button" className="shell-btn shell-btn--primary shell-btn--sm" onClick={() => { onApply(result()); ref.current?.close(); }} data-apply-modal>Aplicar</button>
        </div>
      </FilterDraftContext.Provider>
      <ConfirmDialog ref={confirmRef} title="Excluir filtro salvo" message="Deseja excluir este filtro salvo? Os filtros aplicados agora continuam como estão." confirmLabel="Excluir" onConfirm={removeSaved} />
    </dialog>
  );
}
