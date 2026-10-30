"use client";

import { useEffect, useId, useRef, useState } from "react";
import { SlidersIcon } from "@/components/layout/shellIcons";

export type DisplayChoice<T extends string> = { value: T; label: string };

// Botão "Exibição" + popover da casca nova (protótipo Main.dc.html): Agrupar
// por · Colunas (Essenciais | Todas) · Densidade (Confortável | Compacta).
// Fecha ao clicar fora e com Esc (o foco volta ao botão). Quem usa decide
// onde cada escolha fica (agrupar na URL; colunas e densidade no navegador).
export function DisplayOptions<G extends string, C extends string, D extends string>({
  group,
  columns,
  density,
}: {
  group: { value: G; options: DisplayChoice<G>[]; onChange: (v: G) => void };
  columns: { value: C; options: [DisplayChoice<C>, DisplayChoice<C>]; onChange: (v: C) => void };
  density: { value: D; options: [DisplayChoice<D>, DisplayChoice<D>]; onChange: (v: D) => void };
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const groupId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const segmented = <T extends string>(label: string, s: { value: T; options: DisplayChoice<T>[]; onChange: (v: T) => void }) => (
    <div className="shell-display__field">
      <span>{label}</span>
      <div role="group" aria-label={label} className="shell-seg">
        {s.options.map((o) => (
          <button key={o.value} type="button" className="shell-seg__btn" aria-pressed={s.value === o.value} onClick={() => s.onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="shell-display" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="shell-btn shell-btn--outline"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        data-display-options
      >
        <SlidersIcon size={16} strokeWidth={1.8} />
        Exibição
      </button>
      {open && (
        <div id={panelId} className="shell-display__panel" role="dialog" aria-label="Opções de exibição">
          <label className="shell-display__field" htmlFor={groupId}>
            <span>Agrupar por</span>
            <select id={groupId} className="shell-select shell-select--sm" value={group.value} onChange={(e) => group.onChange(e.target.value as G)} data-display-group>
              {group.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          {segmented("Colunas", columns)}
          {segmented("Densidade", density)}
        </div>
      )}
    </div>
  );
}
