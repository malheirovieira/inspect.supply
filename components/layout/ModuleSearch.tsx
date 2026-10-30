"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { railModules } from "@/lib/navigation/railNavigation";
import { searchScreens } from "@/lib/navigation/searchScreens";
import { cn } from "@/lib/utils";
import { useLeaveGuard } from "./UnsavedChanges";
import { useTabNavigation } from "./OpenTabs";
import { EnterIcon, SearchIcon } from "./shellIcons";

// Busca da barra do topo: nada aparece até a pessoa digitar; aí mostra as
// telas do menu que batem com o texto (lib/navigation/searchScreens.ts).
// Registros (produtos, fornecedores, pedidos…) entram aqui a cada fase.
// Ctrl+K (⌘K) foca o campo; setas escolhem, Enter abre, Esc fecha. Os
// resultados descem grudados no campo e a tela escurece enquanto a lista
// está aberta; clique no escurecimento fecha, como Esc.
export function ModuleSearch({ role }: { role: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const leaveGuard = useLeaveGuard();
  const tabNavigate = useTabNavigation();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const modules = useMemo(() => railModules({ role }), [role]);
  const trimmed = query.trim();
  const results = useMemo(() => searchScreens(trimmed, modules), [trimmed, modules]);

  useEffect(() => setActive(0), [trimmed]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    function onDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  // Fecha e limpa a busca depois de escolher um resultado.
  const reset = useCallback(() => {
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
  }, []);

  useEffect(() => reset(), [pathname, reset]);

  // Enter: mesma navegação do clique; com alteração não salva, confirma antes.
  function go(href: string) {
    reset();
    if (tabNavigate?.(href)) return;
    leaveGuard(() => router.push(href));
  }

  const showPanel = open && trimmed.length > 0;
  const iconOf = (id: string) => modules.find((m) => m.id === id)?.icon;

  return (
    <>
      {showPanel && <div aria-hidden="true" className="shell-search-overlay" onMouseDown={() => setOpen(false)} />}
      <div ref={wrapperRef} className={cn("fin-module-search shell-search", showPanel && "shell-search--open")}>
        <div className="relative">
          <SearchIcon size={16} strokeWidth={1.8} className="shell-search__icon" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={showPanel}
            aria-controls={listId}
            aria-activedescendant={showPanel && results[active] ? `${listId}-${active}` : undefined}
            aria-label="Pesquisar no sistema"
            placeholder="Pesquisar"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && results[active]) {
                e.preventDefault();
                go(results[active].href);
              } else if (e.key === "Escape") {
                setOpen(false);
                inputRef.current?.blur();
              }
            }}
            className="h-[42px] w-full rounded-[var(--radius-control)] border border-transparent bg-[var(--field-bg)] pl-11 pr-20 text-sm text-[var(--label)] outline-none transition-colors placeholder:text-[var(--field-placeholder)] hover:bg-[var(--field-bg-hover)] focus:border-[var(--accent)] focus:bg-white focus:shadow-[0_0_0_3px_var(--focus-halo)] [&::-webkit-search-cancel-button]:hidden shell-search__input"
          />
          {showPanel ? (
            <button
              type="button"
              className="shell-search__key shell-search__key--button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setOpen(false);
                inputRef.current?.blur();
              }}
            >
              Esc
            </button>
          ) : (
            <kbd aria-hidden="true" className="shell-search__key">
              Ctrl K
            </kbd>
          )}
        </div>

        {showPanel && (
          <div className="absolute left-0 right-0 top-full z-30 max-h-[60vh] overflow-y-auto bg-white shell-search__results">
            {results.length === 0 ? (
              <p className="shell-search__empty">Nada encontrado para “{trimmed}”.</p>
            ) : (
              <ul id={listId} role="listbox" aria-label="Resultados" className="m-0 list-none shell-search__list">
                <li role="presentation">
                  <div className="shell-search__group shell-search__group--first">Telas</div>
                </li>
                {results.map((r, index) => {
                  const Icon = iconOf(r.moduleId);
                  return (
                    <li key={r.key} role="presentation">
                      <Link
                        href={r.href}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={index === active}
                        onMouseEnter={() => setActive(index)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={reset}
                        className="shell-search__option"
                      >
                        {Icon && <Icon aria-hidden="true" size={17} strokeWidth={1.7} />}
                        <span className="min-w-0 flex-1 truncate">
                          <span className="shell-search__option-label">{r.label}</span>
                          <span className="shell-search__option-detail"> · {r.soon ? `${r.module} · Em breve` : r.module}</span>
                        </span>
                        {index === active && <EnterIcon size={15} strokeWidth={1.8} />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="shell-search__footer" aria-hidden="true">
              <span><kbd>↑</kbd><kbd>↓</kbd>navegar</span>
              <span><kbd>Enter</kbd>abrir</span>
              <span><kbd>Esc</kbd>fechar</span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
