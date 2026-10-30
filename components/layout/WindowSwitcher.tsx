"use client";

import { useEffect, useRef, useState } from "react";
import { useWorkTabs } from "./WorkTabsProvider";
import { WindowRestoreIcon } from "./shellIcons";
import { stepSwitcher, switcherItems, type SwitcherItem, type WindowMode } from "@/lib/navigation/tabWindows";
import { WINDOW_SWITCHER_EVENT, type SwitcherAction } from "@/lib/navigation/tabWorkspace";

// Chegar às janelas de baixo sem fechar a de cima (pedido de 2026-10-30):
//  - OpenWindowsButton: na barra fixa do topo, mostra quantas abas estão
//    abertas e lista as janelas (a da frente primeiro) com as abas de cada
//    uma; clicar numa aba traz a janela dela para a frente.
//  - WindowSwitcherOverlay: Alt+Q, como o Alt+Tab (que é do Windows e nunca
//    chega ao navegador): segure Alt, toque Q para passar (Shift+Q volta),
//    solte Alt para ir; Esc cancela. Com o foco dentro de uma aba, a ponte
//    repassa as teclas (EmbeddedTabBridge, mensagem "switcher").
// Regras em lib/navigation/tabWindows.ts (switcherItems, stepSwitcher).

const MODE_LABELS: Record<WindowMode, string> = { max: "Maximizada", left: "Meia tela à esquerda", right: "Meia tela à direita", free: "Restaurada" };

export function OpenWindowsButton() {
  const context = useWorkTabs();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    // Clique fora (também dentro de uma aba: a moldura repete o pointerdown).
    const onDown = (event: PointerEvent) => { if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey); };
  }, [open]);

  if (!context || context.state.tabs.length === 0) return null;
  const { state, windows, modules, activate } = context;
  const front = [...windows.order].reverse().map((id) => windows.windows[id]).filter(Boolean);
  const total = state.tabs.length;
  const label = `${total} ${total === 1 ? "aba aberta" : "abas abertas"} em ${front.length} ${front.length === 1 ? "janela" : "janelas"}`;

  return (
    <div ref={wrapperRef} className="shell-windows" data-open-windows>
      <button type="button" className="shell-topbar__icon shell-windows__button" aria-haspopup="true" aria-expanded={open} aria-label={`Janelas abertas: ${label}`} title={`${label} (Alt+Q alterna)`} onClick={() => setOpen((v) => !v)}>
        <WindowRestoreIcon size={18} strokeWidth={1.6} />
        <span className="shell-windows__count" aria-hidden="true">{total > 99 ? "99+" : total}</span>
      </button>
      {open && (
        <div className="shell-windows__panel" role="dialog" aria-label="Janelas abertas">
          <div className="shell-windows__head">
            <span>{label}</span>
            <kbd>Alt+Q</kbd>
          </div>
          {front.map((win, index) => (
            <section key={win.id} className="shell-windows__group" aria-label={`Janela ${index + 1}`}>
              <div className="shell-windows__group-title">
                {index === 0 ? "Na frente" : `Janela ${index + 1}`} · {MODE_LABELS[win.mode]}
              </div>
              <ul>
                {state.tabs.filter((tab) => win.tabIds.includes(tab.id)).map((tab) => {
                  const Icon = modules.find((m) => m.id === tab.icon)?.icon;
                  const current = tab.id === state.activeId;
                  return (
                    <li key={tab.id}>
                      <button type="button" className="shell-windows__item" aria-current={current ? "page" : undefined} onClick={() => { activate(tab.id); setOpen(false); }}>
                        {Icon && <Icon aria-hidden="true" size={15} strokeWidth={1.8} />}
                        <span>{tab.label}</span>
                        {tab.id === win.activeTabId && !current && <span className="shell-windows__hint">aba da janela</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function WindowSwitcherOverlay() {
  const context = useWorkTabs();
  const [items, setItems] = useState<SwitcherItem[] | null>(null);
  const [index, setIndex] = useState(0);
  const itemsRef = useRef<SwitcherItem[] | null>(null);
  const indexRef = useRef(0);
  itemsRef.current = items;
  indexRef.current = index;
  const contextRef = useRef(context);
  contextRef.current = context;

  useEffect(() => {
    const act = (action: SwitcherAction) => {
      const ctx = contextRef.current;
      if (!ctx) return;
      if (action === "next" || action === "prev") {
        const dir = action === "next" ? 1 : -1;
        if (!itemsRef.current) {
          const list = switcherItems(ctx.windows);
          if (list.length === 0) return;
          setItems(list);
          // Primeiro toque: já marca a janela de baixo (como o Alt+Tab).
          setIndex(stepSwitcher(0, list.length, dir));
        } else setIndex((i) => stepSwitcher(i, itemsRef.current!.length, dir));
        return;
      }
      const chosen = action === "commit" ? itemsRef.current?.[indexRef.current] : null;
      setItems(null);
      setIndex(0);
      if (chosen) ctx.activate(chosen.tabId);
    };
    const onEvent = (event: Event) => act((event as CustomEvent<SwitcherAction>).detail);
    const onDown = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyQ") {
        event.preventDefault();
        act(event.shiftKey ? "prev" : "next");
      } else if (itemsRef.current && event.key === "Escape") {
        event.preventDefault();
        act("cancel");
      }
    };
    const onUp = (event: KeyboardEvent) => { if (itemsRef.current && event.key === "Alt") act("commit"); };
    // Saiu da janela do navegador com o Alt segurado: não fica preso aberto.
    // (Foco indo para dentro de uma aba também tira o foco da moldura — esse caso fica.)
    const onBlur = () => { if (itemsRef.current && document.activeElement?.tagName !== "IFRAME") act("cancel"); };
    document.addEventListener(WINDOW_SWITCHER_EVENT, onEvent);
    window.addEventListener("keydown", onDown, true);
    window.addEventListener("keyup", onUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener(WINDOW_SWITCHER_EVENT, onEvent);
      window.removeEventListener("keydown", onDown, true);
      window.removeEventListener("keyup", onUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  if (!context || !items) return null;
  const { state, modules } = context;
  return (
    <div className="shell-switcher" role="dialog" aria-label="Alternar janelas" data-window-switcher>
      <ul className="shell-switcher__list">
        {items.map((item, i) => {
          const tab = state.tabs.find((t) => t.id === item.tabId);
          const Icon = modules.find((m) => m.id === tab?.icon)?.icon;
          return (
            <li key={item.key}>
              <button
                type="button"
                className="shell-switcher__item"
                aria-current={i === index || undefined}
                onPointerEnter={() => setIndex(i)}
                onClick={() => { setItems(null); context.activate(item.tabId); }}
              >
                <span className="shell-switcher__icon" aria-hidden="true">{Icon ? <Icon size={22} strokeWidth={1.6} /> : null}</span>
                <span className="shell-switcher__label">{tab?.label ?? "Aba"}</span>
                <span className="shell-switcher__detail">
                  {item.tabCount > 1 && items.length > 1 && items[0].windowId !== items[1].windowId ? `${item.tabCount} abas · ` : ""}
                  {MODE_LABELS[item.mode]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="shell-switcher__hint">Segure Alt e toque Q para passar · solte Alt para abrir · Esc cancela</p>
    </div>
  );
}
