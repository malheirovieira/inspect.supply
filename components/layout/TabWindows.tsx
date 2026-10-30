"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useWorkTabs, type WindowAction } from "./WorkTabsProvider";
import { WindowTabStrip } from "./OpenTabs";
import { WindowSwitcherOverlay } from "./WindowSwitcher";
import { ArrowLeftIcon, CloseIcon, ReloadIcon, WindowMaximizeIcon, WindowRestoreIcon } from "./shellIcons";
import { tabForRoute, type RailNavModule } from "@/lib/navigation/railNavigation";
import { NEWS_TAB_ID } from "@/lib/navigation/tabWorkspace";
import {
  WINDOW_CHROME, WINDOW_CHROME_MOBILE, WINDOW_EDGES, contentRect, defaultFreeRect, layoutRect, moveRect, rectUnderPointer, resizeRect, snapZone, windowCrumbs,
  type BrowserWindow, type Edge, type Rect, type Size,
} from "@/lib/navigation/tabWindows";

// Área de trabalho (casca nova, pedido de 2026-10-29): janelas como as de um
// navegador, abaixo da barra de menus fixa. Cada janela tem as próprias abas
// no topo (com maximizar/restaurar e fechar) e a barra com voltar,
// recarregar e a trilha. Restaurada, a janela inteira encolhe e aparece o fundo
// "Supply" do Início. Regras em lib/navigation/tabWindows.ts.
//
// Os quadros (iframes) das abas ficam SEMPRE no mesmo lugar do HTML (irmãos,
// depois das janelas) e só são posicionados sobre a janela da aba: mudar uma
// aba de janela, dividir ou restaurar nunca recarrega a página. Mesmo z-index
// da janela + vir depois no HTML = o quadro fica sobre a própria janela e
// abaixo das janelas da frente. Abaixo de 768px: sempre maximizada, sem a
// linha de abas.

const MOBILE_QUERY = "(max-width: 767px)";
const DRAG_THRESHOLD = 4;
type Live = { windowId: string; rect: Rect } | null;

function useMobile(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return mobile;
}

export function TabWorkspace({ children }: { children: ReactNode }) {
  const context = useWorkTabs();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const areaRef = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState<Size>({ w: 0, h: 0 });
  const [preview, setPreview] = useState<Rect | null>(null);
  const [live, setLive] = useState<Live>(null);
  const mobile = useMobile();

  useLayoutEffect(() => {
    const node = areaRef.current;
    if (!node) return;
    const measure = () => setArea({ w: node.clientWidth, h: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [Boolean(context)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!context) return children;
  const { state, frames, windows, registerFrame, frameLoaded, ready, modules, canOpenNews } = context;
  const requested = tabForRoute(pathname + (search ? `?${search}` : ""), modules);
  const blockedNews = requested?.id === NEWS_TAB_ID && !canOpenNews;
  const showWindows = state.activeId !== null;
  const chrome = mobile ? WINDOW_CHROME_MOBILE : WINDOW_CHROME;
  const ordered = windows.order.map((id) => windows.windows[id]).filter(Boolean);
  const front = ordered[ordered.length - 1]?.id ?? null;
  const rectOf = (win: BrowserWindow, index: number): Rect =>
    live?.windowId === win.id ? live.rect : layoutRect(mobile ? { mode: "max", rect: null } : win, area, index);

  return (
    <div ref={areaRef} className="shell-workspace" data-tab-workspace>
      {/* Fundo da área de trabalho: a palavra "Supply", como no Início do Talent. */}
      <div className="shell-desktop" aria-hidden="true"><span className="shell-desktop__word">Supply</span></div>
      <div className="shell-workspace__home" hidden={state.activeId !== null || blockedNews}>{ready || !requested ? children : null}</div>
      {ordered.map((win, index) => (
        <BrowserWindowView
          key={win.id}
          win={win}
          rect={rectOf(win, index)}
          z={index + 1}
          front={win.id === front}
          hidden={!showWindows}
          area={area}
          areaRef={areaRef}
          mobile={mobile}
          modules={modules}
          onLive={(rect) => setLive(rect ? { windowId: win.id, rect } : null)}
          onPreview={setPreview}
        />
      ))}
      {frames.map((frame) => {
        const index = ordered.findIndex((win) => win.tabIds.includes(frame.id));
        const win = ordered[index];
        const visible = showWindows && Boolean(win) && win.activeTabId === frame.id;
        const mode = mobile ? "max" : win?.mode ?? "max";
        const box = win ? contentRect(mode, rectOf(win, index), chrome) : { x: 0, y: 0, w: 0, h: 0 };
        const label = state.tabs.find((tab) => tab.id === frame.id)?.label ?? "Aba de trabalho";
        return (
          <div
            key={frame.id}
            className="shell-window__page"
            data-work-tab={frame.id}
            data-mode={mode}
            hidden={!visible}
            style={{ left: box.x, top: box.y, width: box.w, height: box.h, zIndex: index + 1 }}
          >
            <iframe ref={(node) => registerFrame(frame.id, node)} src={frame.src} title={label} className="shell-workspace__frame" onLoad={() => frameLoaded(frame.id)} allow="clipboard-write" />
          </div>
        );
      })}
      {showWindows && !mobile && ordered.map((win, index) => win.mode === "free" && (
        <WindowEdges key={win.id} win={win} rect={rectOf(win, index)} z={index + 1} area={area} onLive={(rect) => setLive(rect ? { windowId: win.id, rect } : null)} />
      ))}
      <WindowSwitcherOverlay />
      {preview && showWindows && (
        <div aria-hidden="true" className="shell-window-preview" style={{ left: preview.x, top: preview.y, width: preview.w, height: preview.h }} />
      )}
    </div>
  );
}

type ViewProps = {
  win: BrowserWindow;
  rect: Rect;
  z: number;
  front: boolean;
  hidden: boolean;
  area: Size;
  areaRef: RefObject<HTMLDivElement | null>;
  mobile: boolean;
  modules: RailNavModule[];
  onLive: (rect: Rect | null) => void;
  onPreview: (rect: Rect | null) => void;
};

function BrowserWindowView({ win, rect, z, front, hidden, area, areaRef, mobile, modules, onLive, onPreview }: ViewProps) {
  const context = useWorkTabs()!;
  const liveRef = useRef<Rect | null>(null);
  const activeTab = win.activeTabId;
  const frame = context.frames.find((item) => item.id === activeTab);
  const tab = context.state.tabs.find((item) => item.id === activeTab);
  const crumbs = windowCrumbs(frame?.route ?? tab?.route ?? "/", modules);
  const maximized = win.mode === "max";
  const act = (action: WindowAction) => context.windowAction(win.id, action);
  const focus = () => { if (activeTab && context.state.activeId !== activeTab) context.activate(activeTab); };

  const setMoving = (moving: boolean) => {
    const node = areaRef.current;
    if (moving) node?.setAttribute("data-window-moving", "");
    else node?.removeAttribute("data-window-moving");
  };
  const update = (next: Rect) => { liveRef.current = next; onLive(next); };
  const finish = () => { liveRef.current = null; onLive(null); onPreview(null); setMoving(false); };

  // Arrastar pela linha das abas (fora das abas e dos botões). Maximizada ou
  // encaixada: ao passar de 4px, solta no tamanho flutuante sob o ponteiro.
  // Perto da borda de cima maximiza; da esquerda/direita, ocupa a metade.
  function startDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (mobile || event.button !== 0 || (event.target as Element).closest("button, a, .shell-tab")) return;
    const handle = event.currentTarget;
    const box = areaRef.current?.getBoundingClientRect();
    if (!box) return;
    const origin = { x: event.clientX, y: event.clientY };
    const grab = { x: origin.x - box.left, y: origin.y - box.top };
    const grabOffsetY = grab.y - rect.y;
    const start = rect;
    let base: Rect | null = win.mode === "free" ? rect : null;
    let moved = false;
    let zone: ReturnType<typeof snapZone> = null;
    handle.setPointerCapture(event.pointerId);
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - origin.x;
      const dy = ev.clientY - origin.y;
      if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      if (!moved) { moved = true; setMoving(true); focus(); }
      if (!base) base = rectUnderPointer(win, start, grab, grabOffsetY, area);
      update(moveRect(base, dx, dy, area));
      zone = snapZone({ x: ev.clientX - box.left, y: ev.clientY - box.top }, area);
      onPreview(zone ? layoutRect({ mode: zone, rect: null }, area) : null);
    };
    const onEnd = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      const last = liveRef.current;
      finish();
      if (moved) {
        if (zone) act({ type: "snap", mode: zone });
        else if (last) act({ type: "free", rect: last });
      }
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  }

  // Aba solta fora da linha: na linha de outra janela, vai para ela; em
  // qualquer outro lugar, abre numa janela nova sob o ponteiro.
  function dropTab(tabId: string, pointer: { x: number; y: number }) {
    const target = document.elementsFromPoint(pointer.x, pointer.y)
      .map((node) => node.closest<HTMLElement>("[data-window-tabs]"))
      .find((node) => node && node.dataset.windowTabs !== win.id);
    if (target?.dataset.windowTabs) {
      act({ type: "move-tab", tabId, to: { windowId: target.dataset.windowTabs } });
      return;
    }
    const box = areaRef.current?.getBoundingClientRect();
    if (!box) return;
    const size = win.rect ?? defaultFreeRect(area);
    act({ type: "move-tab", tabId, to: { rect: { x: pointer.x - box.left - 90, y: pointer.y - box.top - 18, w: size.w, h: size.h } } });
  }

  return (
    <section
      className="shell-window"
      aria-label={`Janela: ${tab?.label ?? "Supply"}`}
      data-window-id={win.id}
      data-mode={mobile ? "max" : win.mode}
      data-active={front || undefined}
      hidden={hidden}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: z }}
      onPointerDownCapture={focus}
    >
      {/* Corpo com o recorte arredondado; os puxadores de redimensionar ficam
          fora dele (senão o canto arredondado os recortaria). */}
      <div className="shell-window__body">
        <div className="shell-window__title" onPointerDown={startDrag} onDoubleClick={(e) => { if (!mobile && !(e.target as Element).closest("button, a, .shell-tab")) act({ type: "toggle-max" }); }}>
          <WindowTabStrip windowId={win.id} tabIds={win.tabIds} activeTabId={activeTab} onDropOutside={dropTab}>
            {!mobile && (
              // Só maximizar/restaurar e fechar (sem botão de dividir — pedido de
              // 2026-10-30); a metade da tela continua arrastando até a borda.
              <div className="shell-window__controls">
                <button type="button" className="shell-window__btn" aria-label={maximized ? "Restaurar" : "Maximizar"} title={maximized ? "Restaurar" : "Maximizar"} onClick={() => act({ type: "toggle-max" })}>
                  {maximized ? <WindowRestoreIcon size={15} strokeWidth={1.8} /> : <WindowMaximizeIcon size={15} strokeWidth={1.8} />}
                </button>
                <button type="button" className="shell-window__btn shell-window__btn--close" aria-label="Fechar janela" title="Fechar janela" onClick={() => context.closeWindow(win.id)}>
                  <CloseIcon size={16} strokeWidth={1.8} />
                </button>
              </div>
            )}
          </WindowTabStrip>
        </div>
        <div className="shell-window__bar">
          <button type="button" className="shell-window__btn" aria-label="Voltar" title="Voltar" disabled={!frame || frame.history.length < 2} onClick={() => activeTab && context.back(activeTab)}>
            <ArrowLeftIcon size={16} strokeWidth={1.8} />
          </button>
          <button type="button" className="shell-window__btn" aria-label="Recarregar" title="Recarregar" disabled={!frame} onClick={() => activeTab && context.reload(activeTab)}>
            <ReloadIcon size={16} strokeWidth={1.8} />
          </button>
          <nav className="shell-window__crumbs" aria-label="Você está em">
            <ol>
              {crumbs.map((crumb, index) => (
                <li key={`${index}-${crumb.label}`}>
                  {crumb.href && activeTab ? (
                    <button type="button" className="shell-window__crumb" onClick={() => context.go(activeTab, crumb.href!)}>{crumb.label}</button>
                  ) : (
                    <span className="shell-window__crumb" aria-current={index === crumbs.length - 1 ? "page" : undefined}>{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          {mobile && (
            <button type="button" className="shell-window__btn shell-window__btn--close" aria-label="Fechar janela" title="Fechar janela" onClick={() => context.closeWindow(win.id)}>
              <CloseIcon size={16} strokeWidth={1.8} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// Puxadores de redimensionar (só flutuante). Ficam numa camada própria, DEPOIS
// dos quadros e com o z-index da janela: acima da própria página, abaixo das
// janelas da frente. Avançam 4px para fora, como as bordas do Windows.
function WindowEdges({ win, rect, z, area, onLive }: { win: BrowserWindow; rect: Rect; z: number; area: Size; onLive: (rect: Rect | null) => void }) {
  const context = useWorkTabs()!;
  const liveRef = useRef<Rect | null>(null);
  function startResize(edge: Edge, event: ReactPointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    if (win.activeTabId && context.state.activeId !== win.activeTabId) context.activate(win.activeTabId);
    const handle = event.currentTarget;
    const workspace = handle.closest("[data-tab-workspace]");
    const origin = { x: event.clientX, y: event.clientY };
    const start = rect;
    handle.setPointerCapture(event.pointerId);
    workspace?.setAttribute("data-window-moving", "");
    const onMove = (ev: PointerEvent) => {
      liveRef.current = resizeRect(start, edge, ev.clientX - origin.x, ev.clientY - origin.y, area);
      onLive(liveRef.current);
    };
    const onEnd = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      workspace?.removeAttribute("data-window-moving");
      const last = liveRef.current;
      liveRef.current = null;
      onLive(null);
      if (last) context.windowAction(win.id, { type: "free", rect: last });
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  }
  return (
    <div className="shell-window__edges" data-window-edges={win.id} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, zIndex: z }}>
      {WINDOW_EDGES.map((edge) => (
        <span key={edge} aria-hidden="true" className="shell-window__edge" data-edge={edge} onPointerDown={(e) => startResize(edge, e)} />
      ))}
    </div>
  );
}
