"use client";

import { useContext, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CloseIcon } from "./shellIcons";
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { tabPath, type RailNavModule } from "@/lib/navigation/railNavigation";
import { WorkTabsContext as OpenTabsContext } from "./WorkTabsProvider";
import { useShellDots } from "./ShellDots";
export { OpenTabsProvider, useOpenTabsState, useTabNavigation } from "./WorkTabsProvider";

// Linha de abas de UMA janela (como no navegador — pedido de 2026-10-29): fica
// no topo da janela e encolhe com ela; à direita, os botões da janela
// (children: dividir, maximizar/restaurar, fechar). Sem botão "+". Arrastar uma
// aba reordena (dnd-kit; o arrasto só começa depois de 5px, então o clique
// continua ativando); arrastar para FORA da linha abre a aba numa janela nova,
// e soltar na linha de outra janela leva a aba para ela (onDropOutside).
// Teclado: setas movem o foco, Ctrl+Shift+setas movem a aba, Delete fecha.
// Abaixo de 768px a linha não aparece (CSS).
export function WindowTabStrip({
  windowId,
  tabIds,
  activeTabId,
  onDropOutside,
  children,
}: {
  windowId: string;
  tabIds: readonly string[];
  activeTabId: string | null;
  // Aba solta fora da linha: ponteiro na tela.
  onDropOutside: (tabId: string, pointer: { x: number; y: number }) => void;
  children?: ReactNode;
}) {
  const ctx = useContext(OpenTabsContext);
  const stripRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const dots = useShellDots();
  if (!ctx) return null;
  const { state, modules, activate, close, move } = ctx;
  const tabs = state.tabs.filter((tab) => tabIds.includes(tab.id));
  const activeIndex = tabs.findIndex((t) => t.id === activeTabId);

  function focusTab(id: string) {
    requestAnimationFrame(() => stripRef.current?.querySelector<HTMLButtonElement>(`[data-tab-id="${id}"] .shell-tab__main`)?.focus());
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number, id: string) {
    const buttons = [...(stripRef.current?.querySelectorAll<HTMLButtonElement>(".shell-tab__main") ?? [])];
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && e.ctrlKey && e.shiftKey) {
      e.preventDefault();
      const neighbor = tabs[index + (e.key === "ArrowRight" ? 1 : -1)];
      if (neighbor) move(id, state.tabs.findIndex((t) => t.id === neighbor.id));
      focusTab(id);
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const next = (index + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
      buttons[next]?.focus();
    } else if (e.key === "Delete") {
      e.preventDefault();
      (buttons[index + 1] ?? buttons[index - 1])?.focus();
      close(id);
    }
  }

  // O quadro (iframe) não pode "engolir" o ponteiro durante o arrasto.
  const setMoving = (moving: boolean) => {
    const area = stripRef.current?.closest("[data-tab-workspace]");
    if (moving) area?.setAttribute("data-window-moving", "");
    else area?.removeAttribute("data-window-moving");
  };

  function onDragEnd({ active, over, delta, activatorEvent }: DragEndEvent) {
    setMoving(false);
    const start = activatorEvent as PointerEvent | null;
    const strip = stripRef.current?.getBoundingClientRect();
    if (start && strip && "clientX" in start) {
      const pointer = { x: start.clientX + delta.x, y: start.clientY + delta.y };
      // Mais de 24px acima/abaixo da linha: saiu da janela.
      if (pointer.y < strip.top - 24 || pointer.y > strip.bottom + 24) {
        onDropOutside(String(active.id), pointer);
        return;
      }
    }
    if (!over || active.id === over.id) return;
    move(String(active.id), state.tabs.findIndex((t) => t.id === over.id));
  }

  return (
    <div ref={stripRef} role="navigation" aria-label="Abas da janela" className="shell-tabs shell-window__tabs" data-window-tabs={windowId}>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={() => setMoving(true)} onDragCancel={() => setMoving(false)} onDragEnd={onDragEnd}>
        <SortableContext items={tabs.map((t) => t.id)} strategy={horizontalListSortingStrategy}>
          {tabs.map((tab, index) => {
            const active = tab.id === activeTabId;
            const module = modules.find((m) => m.id === tab.icon);
            // Separador entre inativas (não encosta na ativa).
            const separator = !active && index < tabs.length - 1 && index + 1 !== activeIndex;
            return (
              <SortableTab
                key={tab.id}
                id={tab.id}
                label={tab.label}
                title={tabPath(tab, modules)}
                Icon={module?.icon}
                active={active}
                separator={separator}
                dot={Boolean(dots[tab.id])}
                onActivate={() => activate(tab.id)}
                onClose={() => close(tab.id)}
                onKeyDown={(e) => onKeyDown(e, index, tab.id)}
              />
            );
          })}
        </SortableContext>
      </DndContext>
      {children}
      <span id={`shell-tabs-hint-${windowId}`} className="sr-only">
        Arraste ou use Ctrl+Shift+setas para mudar a ordem; arraste para fora para abrir numa janela nova; Delete fecha.
      </span>
    </div>
  );
}

function SortableTab({
  id,
  label,
  title,
  Icon,
  active,
  separator,
  dot,
  onActivate,
  onClose,
  onKeyDown,
}: {
  id: string;
  label: string;
  title: string;
  Icon?: RailNavModule["icon"];
  active: boolean;
  separator: boolean;
  // Novidade na tela da aba (ex.: resposta da Maju que chegou fora dela).
  dot: boolean;
  onActivate: () => void;
  onClose: () => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => void;
}) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id });
  // As vizinhas só andam na horizontal; a aba arrastada segue o ponteiro
  // (pode sair da linha para abrir numa janela nova).
  const style = { transform: transform ? `translate3d(${Math.round(transform.x)}px, ${isDragging ? Math.round(transform.y) : 0}px, 0)` : undefined, transition };
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="shell-tab"
      data-tab-id={id}
      data-active={active || undefined}
      data-dragging={isDragging || undefined}
      title={title}
      {...listeners}
    >
      <button type="button" className="shell-tab__main" aria-current={active ? "page" : undefined} onClick={onActivate} onKeyDown={onKeyDown}>
        {Icon && <Icon aria-hidden="true" size={14} className="shell-tab__icon" strokeWidth={1.8} />}
        <span className="shell-tab__label">{label}</span>
        {dot && (
          <>
            <span aria-hidden="true" className="shell-tab__dot" />
            <span className="sr-only"> — tem novidade</span>
          </>
        )}
      </button>
      <button type="button" className="shell-tab__close" aria-label={`Fechar ${label}`} onClick={onClose} onPointerDown={(e) => e.stopPropagation()}>
        <CloseIcon size={11} strokeWidth={2.4} />
      </button>
      {separator && <span aria-hidden="true" className="shell-tab__sep" />}
    </div>
  );
}
