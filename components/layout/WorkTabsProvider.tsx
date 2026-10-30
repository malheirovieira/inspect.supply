"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useUnsavedChanges } from "./UnsavedChanges";
import { EMPTY_TABS, closeTab, moveTab, restoreTabs, sanitizeRoute, serializeTabs, visitRoute, type TabsState } from "@/lib/navigation/openTabs";
import { tabForRoute, type RailNavModule } from "@/lib/navigation/railNavigation";
import { NEWS_ROUTE, NEWS_TAB_ID, TAB_FRAME_CHANNEL, WINDOW_SWITCHER_EVENT, newsSessionKey, readTabFrameMessage, tabFrameSrc, workspaceRoute } from "@/lib/navigation/tabWorkspace";
import {
  EMPTY_WINDOWS, WINDOW_KEYS, frontWindow, keyAction, moveTabTo, parseWindows, popRoute, pushRoute, serializeWindows,
  setFreeRect, snapTo, syncTabs, toggleMaximize, windowsStorageKey, type Rect, type WindowMode, type WindowsState,
} from "@/lib/navigation/tabWindows";

// history: rotas que a aba visitou (Voltar), só na memória da página.
type WorkFrame = { id: string; src: string; route: string; dirty: boolean; history: string[] };
// Ações das janelas (lib/navigation/tabWindows.ts). Valem para a janela
// indicada; move-tab tira uma aba da janela dela (arrastar a aba para fora).
export type WindowAction =
  | { type: "toggle-max" }
  | { type: "snap"; mode: Exclude<WindowMode, "free"> }
  | { type: "free"; rect: Rect }
  | { type: "key"; key: string }
  | { type: "move-tab"; tabId: string; to: { windowId: string } | { rect: Rect } };
type WorkTabs = {
  state: TabsState;
  modules: RailNavModule[];
  frames: WorkFrame[];
  windows: WindowsState;
  ready: boolean;
  canOpenNews: boolean;
  dots: Partial<Record<string, boolean>>;
  navigate: (route: string, replace?: boolean) => boolean;
  activate: (id: string) => void;
  close: (id: string) => void;
  closeAll: () => void;
  move: (id: string, index: number) => void;
  registerFrame: (id: string, node: HTMLIFrameElement | null) => void;
  frameLoaded: (id: string) => void;
  windowAction: (windowId: string, action: WindowAction) => void;
  closeWindow: (windowId: string) => void;
  back: (id: string) => void;
  reload: (id: string) => void;
  go: (id: string, route: string) => void;
};
export const WorkTabsContext = createContext<WorkTabs | null>(null);
export const useWorkTabs = () => useContext(WorkTabsContext);
const WorkspaceSnapshot = createContext<TabsState | null>(null);
export function useOpenTabsState() {
  const work = useWorkTabs();
  const snapshot = useContext(WorkspaceSnapshot);
  return work?.state ?? snapshot;
}
export function EmbeddedWorkspaceProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<TabsState | null>(null);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = readTabFrameMessage(event.data);
      if (message?.type === "workspace") setSnapshot(message.state);
    };
    window.addEventListener("message", receive);
    window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "ready" }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);
  return <WorkspaceSnapshot.Provider value={snapshot}>{children}</WorkspaceSnapshot.Provider>;
}
export const useTabNavigation = () => useWorkTabs()?.navigate ?? null;

export function OpenTabsProvider({ modules, storageKey, signedInAt = "active", children }: { modules: RailNavModule[]; storageKey: string; signedInAt?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const route = `${pathname}${search ? `?${search}` : ""}`;
  const [state, setState] = useState<TabsState>(EMPTY_TABS);
  const [frames, setFrames] = useState<WorkFrame[]>([]);
  const [ready, setReady] = useState(false);
  const [canOpenNews, setCanOpenNews] = useState(true);
  const [dots, setDots] = useState<Partial<Record<string, boolean>>>({});
  useUnsavedChanges(frames.some((frame) => frame.dirty));
  const stateRef = useRef(state);
  const framesRef = useRef(frames);
  const newsAllowed = useRef(true);
  stateRef.current = state;
  framesRef.current = frames;
  newsAllowed.current = canOpenNews;
  const frameNodes = useRef(new Map<string, HTMLIFrameElement>());
  const initialized = useRef("");
  const confirmRef = useRef<HTMLDialogElement>(null);
  const pendingClose = useRef<(() => void) | null>(null);
  // Janelas (abas como janelas, 2026-10-29): modo/posição de cada uma e a
  // ordem de sobreposição; ficam só na sessão do navegador.
  const [windows, setWindows] = useState<WindowsState>(EMPTY_WINDOWS);
  const windowsRef = useRef(windows);
  windowsRef.current = windows;
  const windowSeq = useRef(0);
  const newWindowId = useCallback(() => `w${Date.now().toString(36)}${++windowSeq.current}`, []);
  // Voltar: rota esperada da janela (a mensagem "route" que chega dela não
  // empilha de novo).
  const pendingBack = useRef(new Map<string, string>());
  const reloadRef = useRef<HTMLDialogElement>(null);
  const pendingReload = useRef<(() => void) | null>(null);
  const welcomeKey = newsSessionKey(storageKey, signedInAt);
  const locatedRoute = useRef<string | null>(null);
  const resolve = useCallback((href: string) => tabForRoute(href, modules), [modules]);

  const locate = useCallback((href: string, replace = false) => {
    locatedRoute.current = href.split("#", 1)[0];
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` === href) return;
    if (replace) window.history.replaceState(null, "", href);
    else window.history.pushState(null, "", href);
  }, []);

  const ensureFrame = useCallback((id: string, href: string) => {
    setFrames((previous) => previous.some((frame) => frame.id === id) ? previous : [...previous, { id, route: href, src: tabFrameSrc(href), dirty: false, history: [href] }]);
  }, []);

  const navigate = useCallback((href: string, replace = false): boolean => {
    const clean = workspaceRoute(href, window.location.origin);
    if (!clean) return false;
    const target = resolve(clean);
    if (!target) {
      if (clean !== "/dashboard") return false;
      setState((previous) => ({ ...previous, activeId: null }));
      router.push(clean, { scroll: false });
      return true;
    }
    if (target.id === NEWS_TAB_ID && !newsAllowed.current) return false;
    const existing = framesRef.current.find((frame) => frame.id === target.id);
    // Clicar no menu de uma tela já aberta retoma o trabalho daquela aba.
    const menuEntry = modules.some((item) => item.links.some((link) => link.href === clean && link.id === target.id));
    const destination = existing?.route && menuEntry ? existing.route : clean;
    const shown = existing?.route ?? destination;
    document.dispatchEvent(new Event("supply:workspace-navigate"));
    setState((previous) => visitRoute(previous, target, shown, Date.now(), Infinity));
    ensureFrame(target.id, destination);
    locate(shown, replace);
    if (existing && !menuEntry && clean !== existing.route) frameNodes.current.get(target.id)?.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "navigate", route: clean }, window.location.origin);
    return true;
  }, [resolve, modules, router, ensureFrame, locate]);

  useEffect(() => {
    const scope = `${storageKey}:${signedInAt}`;
    if (initialized.current === scope) return;
    initialized.current = scope;
    let raw: string | null = null;
    let newsState: string | null = null;
    try { raw = sessionStorage.getItem(storageKey); newsState = sessionStorage.getItem(welcomeKey); } catch {}
    const allowed = newsState !== "closed";
    newsAllowed.current = allowed;
    setCanOpenNews(allowed);
    let initial = restoreTabs(raw, resolve, Infinity);
    if (!allowed) initial = { ...initial, tabs: initial.tabs.filter((tab) => tab.id !== NEWS_TAB_ID) };
    const current = resolve(route);
    initial = visitRoute(initial, current?.id === NEWS_TAB_ID && !allowed ? null : current, route, Date.now(), Infinity);
    setFrames([]);
    frameNodes.current.clear();
    const welcome = resolve(NEWS_ROUTE);
    if (welcome && !newsState) {
      initial = visitRoute(initial, welcome, NEWS_ROUTE, Date.now(), Infinity);
      try { sessionStorage.setItem(welcomeKey, "opened"); } catch {}
      locate(NEWS_ROUTE, true);
      ensureFrame(welcome.id, NEWS_ROUTE);
    } else if (current && (current.id !== NEWS_TAB_ID || allowed)) ensureFrame(current.id, route);
    else if (current?.id === NEWS_TAB_ID) router.replace("/dashboard");
    // Janelas da sessão (quais abas em cada janela, modo e posição). A aba
    // ativa de cada janela carrega quando a janela aparece (efeito abaixo).
    let savedWindows: string | null = null;
    try { savedWindows = sessionStorage.getItem(windowsStorageKey(storageKey)); } catch {}
    setWindows(syncTabs(parseWindows(savedWindows, initial.tabs.map((tab) => tab.id)), initial.tabs.map((tab) => tab.id), initial.activeId, newWindowId));
    setState(initial);
    setReady(true);
  }, [storageKey, signedInAt, welcomeKey, resolve, route, locate, ensureFrame, router]);

  // Voltar/avançar e links do Next também ativam a aba correspondente.
  useEffect(() => {
    if (!ready) return;
    // O endereço publicado pela própria aba já representa seu roteador.
    // Reenviá-lo poderia desfazer uma navegação mais recente do documento.
    if (route === locatedRoute.current) return;
    const target = resolve(route);
    if (target?.id === NEWS_TAB_ID && !newsAllowed.current) { router.replace("/dashboard"); return; }
    setState((previous) => visitRoute(previous, target, route, Date.now(), Infinity));
    if (!target) return;
    const existing = framesRef.current.find((frame) => frame.id === target.id);
    ensureFrame(target.id, route);
    if (existing && existing.route !== route) frameNodes.current.get(target.id)?.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "navigate", route }, window.location.origin);
  }, [route, ready, resolve, ensureFrame, router]);

  useEffect(() => {
    if (!ready) return;
    try { sessionStorage.setItem(storageKey, serializeTabs(state)); } catch {}
  }, [state, ready, storageKey]);

  useEffect(() => {
    if (!ready) return;
    try { sessionStorage.setItem(windowsStorageKey(storageKey), serializeWindows(windows)); } catch {}
  }, [windows, ready, storageKey]);

  // As janelas acompanham as abas: aba nova entra na janela da frente, aba
  // fechada sai, e a janela da aba ativa vem para a frente.
  const tabIdsKey = state.tabs.map((tab) => tab.id).join("|");
  useEffect(() => {
    if (!ready) return;
    setWindows((previous) => syncTabs(previous, tabIdsKey ? tabIdsKey.split("|") : [], state.activeId, newWindowId));
  }, [ready, tabIdsKey, state.activeId, newWindowId]);

  // A aba ativa de cada janela precisa do seu quadro (janelas lado a lado,
  // restauradas da sessão ou recém-divididas aparecem sem ter sido ativadas).
  useEffect(() => {
    for (const win of Object.values(windows.windows)) {
      const tab = win.activeTabId ? stateRef.current.tabs.find((item) => item.id === win.activeTabId) : null;
      if (tab && !framesRef.current.some((frame) => frame.id === tab.id)) ensureFrame(tab.id, tab.route);
    }
  }, [windows, ensureFrame]);

  const activate = useCallback((id: string) => {
    const tab = stateRef.current.tabs.find((item) => item.id === id);
    if (!tab) return;
    const destination = framesRef.current.find((frame) => frame.id === id)?.route ?? tab.route;
    setState((previous) => ({ ...previous, activeId: id }));
    ensureFrame(id, destination);
    locate(destination, true);
  }, [ensureFrame, locate]);

  const forget = useCallback((ids: string[]) => {
    if (ids.includes(NEWS_TAB_ID)) {
      newsAllowed.current = false;
      setCanOpenNews(false);
      try { sessionStorage.setItem(welcomeKey, "closed"); } catch {}
    }
    let next = stateRef.current;
    for (const id of ids) next = closeTab(next, id).state;
    // Como no navegador: fechar a aba ativa ativa outra aba da MESMA janela.
    const owner = Object.values(windowsRef.current.windows).find((win) => stateRef.current.activeId && win.tabIds.includes(stateRef.current.activeId));
    const sibling = owner && ids.includes(stateRef.current.activeId!) ? owner.tabIds.filter((id) => !ids.includes(id)).pop() : undefined;
    if (sibling) next = { ...next, activeId: sibling };
    setState(next);
    setFrames((previous) => previous.filter((frame) => !ids.includes(frame.id)));
    for (const id of ids) { frameNodes.current.delete(id); pendingBack.current.delete(id); }
    if (next.activeId) {
      const tab = next.tabs.find((item) => item.id === next.activeId)!;
      const destination = framesRef.current.find((frame) => frame.id === tab.id)?.route ?? tab.route;
      ensureFrame(tab.id, destination);
      locate(destination, true);
    } else router.replace("/dashboard", { scroll: false });
  }, [welcomeKey, ensureFrame, locate, router]);

  const requestClose = useCallback((ids: string[]) => {
    const discard = () => forget(ids);
    if (!framesRef.current.some((frame) => ids.includes(frame.id) && frame.dirty)) { discard(); return; }
    pendingClose.current = discard;
    confirmRef.current?.showModal();
  }, [forget]);
  const close = useCallback((id: string) => requestClose([id]), [requestClose]);
  const closeAll = useCallback(() => requestClose(stateRef.current.tabs.map((tab) => tab.id)), [requestClose]);
  const move = useCallback((id: string, index: number) => setState((previous) => moveTab(previous, id, index)), []);
  const registerFrame = useCallback((id: string, node: HTMLIFrameElement | null) => {
    if (node) frameNodes.current.set(id, node); else frameNodes.current.delete(id);
  }, []);

  const syncFrameRoute = useCallback((id: string, href: string) => {
    const clean = workspaceRoute(href, window.location.origin);
    if (!clean) return;
    const target = resolve(clean);
    if (!target) {
      if (clean.startsWith("/login") || clean.startsWith("/trocar-senha")) window.location.assign(clean);
      else if (stateRef.current.activeId === id && clean === "/dashboard") navigate(clean, true);
      return;
    }
    if (target.id !== id) {
      navigate(clean);
      // Um redirecionamento de ação pode apontar para outra tela. A origem
      // retoma sua própria rota em vez de se transformar em uma segunda cópia.
      const previous = framesRef.current.find((frame) => frame.id === id)?.route;
      if (previous) frameNodes.current.get(id)?.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "navigate", route: previous }, window.location.origin);
      return;
    }
    // Histórico da janela: a volta pedida pelo botão Voltar desempilha; o
    // resto empilha (como o navegador).
    const expectedBack = pendingBack.current.get(id);
    if (expectedBack !== undefined) pendingBack.current.delete(id);
    setFrames((previous) => previous.map((frame) => {
      if (frame.id !== id) return frame;
      let history = frame.history;
      if (expectedBack === clean) {
        while (history.length > 1 && history[history.length - 1] !== clean) history = popRoute(history).stack;
      } else history = pushRoute(history, clean);
      return { ...frame, route: clean, history };
    }));
    setState((previous) => ({ ...previous, tabs: previous.tabs.map((tab) => tab.id === id ? { ...tab, route: sanitizeRoute(clean) } : tab) }));
    if (stateRef.current.activeId === id) locate(clean, true);
  }, [resolve, navigate, locate]);

  const frameLoaded = useCallback((id: string) => {
    try {
      const href = frameNodes.current.get(id)?.contentWindow?.location.href;
      if (href && href !== "about:blank") syncFrameRoute(id, href);
    } catch { /* Documentos externos não participam da comunicação da aba. */ }
  }, [syncFrameRoute]);

  // ---- Janelas ----
  const windowAction = useCallback((windowId: string, action: WindowAction) => {
    const previous = windowsRef.current;
    let next = previous;
    if (action.type === "toggle-max") next = toggleMaximize(previous, windowId);
    else if (action.type === "snap") next = snapTo(previous, windowId, action.mode);
    else if (action.type === "free") next = setFreeRect(previous, windowId, action.rect);
    else if (action.type === "key") next = keyAction(previous, windowId, action.key) ?? previous;
    else if (action.type === "move-tab") {
      next = moveTabTo(previous, action.tabId, "windowId" in action.to ? { windowId: action.to.windowId } : { newId: newWindowId(), mode: "free", rect: action.to.rect });
    }
    if (next === previous) return;
    windowsRef.current = next;
    setWindows(next);
    // A janela da frente passa a ser a aba ativa (as outras metades/janelas
    // continuam visíveis atrás).
    const tabId = frontWindow(next)?.activeTabId;
    if (tabId && stateRef.current.activeId !== tabId) activate(tabId);
  }, [activate, newWindowId]);

  const closeWindow = useCallback((windowId: string) => {
    const win = windowsRef.current.windows[windowId];
    if (win) requestClose(win.tabIds);
  }, [requestClose]);

  // Navega DENTRO da janela (trilha): a própria aba confirma se houver
  // alteração não salva (EmbeddedTabBridge usa o guard).
  const go = useCallback((id: string, href: string) => {
    const clean = workspaceRoute(href, window.location.origin);
    if (!clean) return;
    frameNodes.current.get(id)?.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "navigate", route: clean }, window.location.origin);
  }, []);

  const back = useCallback((id: string) => {
    const frame = framesRef.current.find((item) => item.id === id);
    const target = frame ? popRoute(frame.history).route : null;
    if (!target) return;
    pendingBack.current.set(id, target);
    go(id, target);
  }, [go]);

  // Recarregar = recarregar o documento da aba (como o F5 do navegador). Com
  // alteração não salva, confirma antes (dentro do quadro o aviso nativo é
  // desligado de propósito — UnsavedChanges).
  const reload = useCallback((id: string) => {
    const run = () => {
      const node = frameNodes.current.get(id);
      try { node?.contentWindow?.location.reload(); } catch { if (node) node.src = node.src; }
    };
    if (!framesRef.current.find((frame) => frame.id === id)?.dirty) { run(); return; }
    pendingReload.current = run;
    reloadRef.current?.showModal();
  }, []);

  useEffect(() => {
    for (const node of frameNodes.current.values()) node.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "workspace", state }, window.location.origin);
  }, [state]);

  // Alt+Shift+setas com o foco fora das abas (barra da janela, faixa, menu).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || !(WINDOW_KEYS as readonly string[]).includes(event.key)) return;
      const win = stateRef.current.activeId ? frontWindow(windowsRef.current) : null;
      if (!win) return;
      event.preventDefault();
      windowAction(win.id, { type: "key", key: event.key });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [windowAction]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const source = [...frameNodes.current].find(([, node]) => node.contentWindow === event.source);
      if (!source) return;
      const [id] = source;
      const data = readTabFrameMessage(event.data);
      if (data?.type === "route") syncFrameRoute(id, data.route);
      else if (data?.type === "navigate") navigate(data.route);
      else if (data?.type === "dirty") setFrames((previous) => previous.map((frame) => frame.id === id ? { ...frame, dirty: data.dirty } : frame));
      else if (data?.type === "search") document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
      else if (data?.type === "pointerdown") {
        // Repete o clique sobre o próprio quadro: para os menus do topo é um
        // clique fora deles (TopNav escuta pointerdown; busca e sino, mousedown).
        const frame = frameNodes.current.get(id);
        frame?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
        frame?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
        // Clicar numa janela de trás a traz para a frente (vira a aba ativa).
        if (stateRef.current.activeId !== id) activate(id);
      }
      else if (data?.type === "switcher") document.dispatchEvent(new CustomEvent(WINDOW_SWITCHER_EVENT, { detail: data.action }));
      else if (data?.type === "window-key") {
        const win = Object.values(windowsRef.current.windows).find((item) => item.tabIds.includes(id));
        if (win) windowAction(win.id, { type: "key", key: data.key });
      }
      else if (data?.type === "ready") frameNodes.current.get(id)?.contentWindow?.postMessage({ channel: TAB_FRAME_CHANNEL, type: "workspace", state: stateRef.current }, window.location.origin);
      else if (data?.type === "maju-unread" && id === "maju") setDots({ maju: data.unread });
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const href = workspaceRoute(anchor.href, window.location.origin);
      if (!href || (!resolve(href) && href !== "/dashboard")) return;
      event.preventDefault();
      event.stopPropagation();
      navigate(href);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!framesRef.current.some((frame) => frame.dirty)) return;
      event.preventDefault(); event.returnValue = "";
    };
    window.addEventListener("message", onMessage);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [navigate, syncFrameRoute, resolve, activate, windowAction]);

  const value = useMemo(
    () => ({ state, modules, frames, windows, ready, canOpenNews, dots, navigate, activate, close, closeAll, move, registerFrame, frameLoaded, windowAction, closeWindow, back, reload, go }),
    [state, modules, frames, windows, ready, canOpenNews, dots, navigate, activate, close, closeAll, move, registerFrame, frameLoaded, windowAction, closeWindow, back, reload, go]
  );
  return (
    <WorkTabsContext.Provider value={value}>
      {children}
      <ConfirmDialog ref={confirmRef} title="Fechar abas sem salvar?" message="Há alterações não salvas nas abas que você está fechando. Ao continuar, elas serão descartadas." confirmLabel="Descartar e fechar" cancelLabel="Continuar trabalhando" onConfirm={() => { const closePending = pendingClose.current; pendingClose.current = null; closePending?.(); }} />
      <ConfirmDialog ref={reloadRef} title="Recarregar sem salvar?" message="Há alterações não salvas nesta janela. Ao recarregar, elas serão perdidas." confirmLabel="Descartar e recarregar" cancelLabel="Continuar trabalhando" onConfirm={() => { const run = pendingReload.current; pendingReload.current = null; run?.(); }} />
    </WorkTabsContext.Provider>
  );
}

// A área das janelas (cada aba como janela) fica em ./TabWindows.tsx.
