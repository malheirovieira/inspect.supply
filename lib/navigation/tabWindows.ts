// Janelas como as de um navegador (pedido de 2026-10-29): abaixo da barra de
// menus — que fica FIXA, como a barra de tarefas do Windows — ficam janelas;
// cada janela tem as próprias abas no topo (com maximizar/restaurar e fechar
// na mesma linha — sem botão de dividir, pedido de 2026-10-30) e, embaixo,
// voltar, recarregar e a trilha no lugar da barra de endereço. Todas as abas
// começam numa janela só, maximizada. Restaurar encolhe a janela inteira (abas
// inclusive) e mostra o fundo "Talent" do Início, como a área de trabalho.
// Meia tela: arrastar a janela até a borda (ou Alt+Shift+setas); arrastar uma
// aba para fora abre outra janela. Puro; testado em tests/unit/tabWindows.test.ts.
import { activeRailLink, type RailNavModule } from "./railNavigation";

export type WindowMode = "max" | "left" | "right" | "free";
export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
// rect = posição/tamanho de quando flutua (lembrado ao maximizar/encaixar).
// tabIds: abas da janela (a ordem de exibição segue a ordem global das abas).
export type BrowserWindow = { id: string; mode: WindowMode; rect: Rect | null; tabIds: string[]; activeTabId: string | null };
// order: de trás para a frente (o último fica por cima).
export type WindowsState = { windows: Record<string, BrowserWindow>; order: string[] };
export type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
type Snap = Exclude<WindowMode, "free">;

export const WINDOW_EDGES: readonly Edge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
export const WINDOW_MIN: Size = { w: 420, h: 280 };
// Altura da moldura da janela (linha das abas 36px + barra 40px — iguais ao
// CSS .shell-window__tabs / .shell-window__bar). No celular só a barra.
export const WINDOW_CHROME = 76;
export const WINDOW_CHROME_MOBILE = 40;
// Distância da borda da área que ativa o encaixe ao arrastar.
export const SNAP_DISTANCE = 16;
const CASCADE = 28;

export const EMPTY_WINDOWS: WindowsState = { windows: {}, order: [] };

const replace = (state: WindowsState, win: BrowserWindow): WindowsState => ({ ...state, windows: { ...state.windows, [win.id]: win } });
export const frontWindow = (state: WindowsState): BrowserWindow | null => {
  const id = state.order[state.order.length - 1];
  return id ? state.windows[id] ?? null : null;
};
export function windowOfTab(state: WindowsState, tabId: string): BrowserWindow | null {
  return Object.values(state.windows).find((w) => w.tabIds.includes(tabId)) ?? null;
}

// ---- Geometria ----

export function clampRect(rect: Rect, area: Size): Rect {
  const w = Math.round(Math.min(Math.max(WINDOW_MIN.w, rect.w), Math.max(WINDOW_MIN.w, area.w)));
  const h = Math.round(Math.min(Math.max(WINDOW_MIN.h, rect.h), Math.max(WINDOW_MIN.h, area.h)));
  const x = Math.round(Math.min(Math.max(0, area.w - w), Math.max(0, rect.x)));
  const y = Math.round(Math.min(Math.max(0, area.h - h), Math.max(0, rect.y)));
  return { x, y, w, h };
}

// Flutuante sem posição salva: 70% da área, centralizada, em cascata.
export function defaultFreeRect(area: Size, cascadeIndex = 0): Rect {
  const w = Math.round(area.w * 0.7);
  const h = Math.round(area.h * 0.75);
  const step = (cascadeIndex % 6) * CASCADE;
  return clampRect({ x: Math.round((area.w - w) / 2) + step, y: Math.round((area.h - h) / 2) + step, w, h }, area);
}

export function layoutRect(win: Pick<BrowserWindow, "mode" | "rect">, area: Size, cascadeIndex = 0): Rect {
  const half = Math.round(area.w / 2);
  if (win.mode === "max") return { x: 0, y: 0, w: area.w, h: area.h };
  if (win.mode === "left") return { x: 0, y: 0, w: half, h: area.h };
  if (win.mode === "right") return { x: half, y: 0, w: area.w - half, h: area.h };
  return clampRect(win.rect ?? defaultFreeRect(area, cascadeIndex), area);
}

// Onde fica a página (quadro) dentro da janela: abaixo da moldura, sem cobrir
// as bordas (flutuante: 1px em volta; encaixada: a linha do meio).
export function contentRect(mode: WindowMode, rect: Rect, chrome: number): Rect {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  if (mode === "free") Object.assign(inset, { top: 1, right: 1, bottom: 1, left: 1 });
  if (mode === "left") inset.right = 1;
  if (mode === "right") inset.left = 1;
  return { x: rect.x + inset.left, y: rect.y + inset.top + chrome, w: Math.max(0, rect.w - inset.left - inset.right), h: Math.max(0, rect.h - inset.top - inset.bottom - chrome) };
}

export function moveRect(start: Rect, dx: number, dy: number, area: Size): Rect {
  return clampRect({ ...start, x: start.x + dx, y: start.y + dy }, area);
}

// Arrastar uma borda/canto: o lado oposto fica parado (como no Windows).
export function resizeRect(start: Rect, edge: Edge, dx: number, dy: number, area: Size): Rect {
  let { x, y, w, h } = start;
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  if (edge.includes("e")) w = Math.min(start.w + dx, area.w - start.x);
  if (edge.includes("s")) h = Math.min(start.h + dy, area.h - start.y);
  if (edge.includes("w")) {
    x = Math.max(0, Math.min(start.x + dx, right - WINDOW_MIN.w));
    w = right - x;
  }
  if (edge.includes("n")) {
    y = Math.max(0, Math.min(start.y + dy, bottom - WINDOW_MIN.h));
    h = bottom - y;
  }
  return clampRect({ x, y, w: Math.max(WINDOW_MIN.w, w), h: Math.max(WINDOW_MIN.h, h) }, area);
}

export function snapZone(pointer: { x: number; y: number }, area: Size): Snap | null {
  if (pointer.y <= SNAP_DISTANCE) return "max";
  if (pointer.x <= SNAP_DISTANCE) return "left";
  if (pointer.x >= area.w - SNAP_DISTANCE) return "right";
  return null;
}

// Arrastar uma janela maximizada/encaixada a solta no tamanho flutuante, sob o
// ponteiro, na mesma proporção horizontal (como no Windows).
export function rectUnderPointer(win: Pick<BrowserWindow, "rect">, current: Rect, pointer: { x: number; y: number }, grabOffsetY: number, area: Size): Rect {
  const size = win.rect ?? defaultFreeRect(area);
  const ratio = current.w > 0 ? (pointer.x - current.x) / current.w : 0.5;
  return clampRect({ x: Math.round(pointer.x - size.w * ratio), y: Math.round(pointer.y - grabOffsetY), w: size.w, h: size.h }, area);
}

// ---- Abas x janelas ----

// Acompanha as abas abertas (lib/navigation/openTabs.ts): aba nova entra na
// janela da frente (ou numa janela nova, se não houver); aba fechada sai; janela
// sem abas some. A aba ativa vira a ativa da janela dela, e essa janela vem
// para a frente.
export function syncTabs(state: WindowsState, tabIds: readonly string[], activeTabId: string | null, newId: () => string): WindowsState {
  let windows: Record<string, BrowserWindow> = {};
  for (const win of Object.values(state.windows)) {
    const kept = win.tabIds.filter((id) => tabIds.includes(id));
    if (kept.length === 0) continue;
    windows[win.id] = { ...win, tabIds: kept, activeTabId: win.activeTabId && kept.includes(win.activeTabId) ? win.activeTabId : kept[kept.length - 1] };
  }
  let order = state.order.filter((id) => id in windows);
  const assigned = new Set(Object.values(windows).flatMap((w) => w.tabIds));
  const loose = tabIds.filter((id) => !assigned.has(id));
  if (loose.length) {
    let target = order[order.length - 1] ? windows[order[order.length - 1]] : null;
    if (!target) {
      target = { id: newId(), mode: "max", rect: null, tabIds: [], activeTabId: null };
      order = [...order, target.id];
    }
    windows = { ...windows, [target.id]: { ...target, tabIds: [...target.tabIds, ...loose], activeTabId: target.activeTabId ?? loose[loose.length - 1] } };
  }
  if (activeTabId) {
    const owner = Object.values(windows).find((w) => w.tabIds.includes(activeTabId));
    if (owner) {
      windows = { ...windows, [owner.id]: { ...owner, activeTabId } };
      order = [...order.filter((id) => id !== owner.id), owner.id];
    }
  }
  return { windows, order };
}

export function bringToFront(state: WindowsState, windowId: string): WindowsState {
  if (state.order[state.order.length - 1] === windowId || !(windowId in state.windows)) return state;
  return { ...state, order: [...state.order.filter((x) => x !== windowId), windowId] };
}

function setMode(state: WindowsState, windowId: string, mode: WindowMode): WindowsState {
  const win = state.windows[windowId];
  return win ? replace(state, { ...win, mode }) : state;
}

export function setFreeRect(state: WindowsState, windowId: string, rect: Rect): WindowsState {
  const win = state.windows[windowId];
  return win ? bringToFront(replace(state, { ...win, mode: "free", rect }), windowId) : state;
}

// Botão maximizar/restaurar e dois cliques na linha das abas.
export function toggleMaximize(state: WindowsState, windowId: string): WindowsState {
  const win = state.windows[windowId];
  return win ? bringToFront(setMode(state, windowId, win.mode === "max" ? "free" : "max"), windowId) : state;
}

// Tira uma aba da janela dela para outra (ou para uma janela nova).
export function moveTabTo(state: WindowsState, tabId: string, target: { windowId: string } | { newId: string; mode: WindowMode; rect: Rect | null }): WindowsState {
  const source = windowOfTab(state, tabId);
  if (!source) return state;
  if ("windowId" in target && target.windowId === source.id) return state;
  // Aba única saindo para uma janela nova: é a própria janela que muda.
  if ("newId" in target && source.tabIds.length === 1) return bringToFront(replace(state, { ...source, mode: target.mode, rect: target.rect ?? source.rect }), source.id);
  let next = state;
  const rest = source.tabIds.filter((id) => id !== tabId);
  if (rest.length) next = replace(next, { ...source, tabIds: rest, activeTabId: source.activeTabId === tabId ? rest[rest.length - 1] : source.activeTabId });
  else {
    const windows = { ...next.windows };
    delete windows[source.id];
    next = { windows, order: next.order.filter((id) => id !== source.id) };
  }
  if ("windowId" in target) {
    const dest = next.windows[target.windowId];
    if (!dest) return state;
    return bringToFront(replace(next, { ...dest, tabIds: [...dest.tabIds, tabId], activeTabId: tabId }), dest.id);
  }
  next = replace(next, { id: target.newId, mode: target.mode, rect: target.rect, tabIds: [tabId], activeTabId: tabId });
  return { ...next, order: [...next.order.filter((id) => id !== target.newId), target.newId] };
}

// Encaixar numa metade: se a janela de trás mais recente já ocupa essa metade,
// ela vai para a outra (as duas ficam lado a lado).
export function snapTo(state: WindowsState, windowId: string, mode: Snap): WindowsState {
  let next = setMode(state, windowId, mode);
  if (mode === "left" || mode === "right") {
    const partner = [...state.order].reverse().find((x) => x !== windowId);
    if (partner && state.windows[partner]?.mode === mode) next = setMode(next, partner, mode === "left" ? "right" : "left");
  }
  return bringToFront(next, windowId);
}

// Alt+Shift+setas (equivalente ao Win+setas).
export const WINDOW_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] as const;
export function keyAction(state: WindowsState, windowId: string, key: string): WindowsState | null {
  const win = state.windows[windowId];
  if (!win) return null;
  if (key === "ArrowLeft") return snapTo(state, windowId, "left");
  if (key === "ArrowRight") return snapTo(state, windowId, "right");
  if (key === "ArrowUp") return bringToFront(setMode(state, windowId, "max"), windowId);
  if (key === "ArrowDown") return win.mode === "free" ? null : bringToFront(setMode(state, windowId, "free"), windowId);
  return null;
}

// ---- Sessão (sessionStorage): janelas, abas de cada uma, modo e posição ----

const MODES: readonly WindowMode[] = ["max", "left", "right", "free"];
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function parseWindows(raw: string | null | undefined, tabIds: readonly string[]): WindowsState {
  if (!raw) return EMPTY_WINDOWS;
  try {
    const data = JSON.parse(raw) as { windows?: Record<string, unknown>; order?: unknown };
    const windows: Record<string, BrowserWindow> = {};
    const used = new Set<string>();
    for (const [id, value] of Object.entries(data.windows ?? {})) {
      if (!/^[\w-]{1,40}$/.test(id) || !value || typeof value !== "object") continue;
      const v = value as { mode?: unknown; rect?: unknown; tabIds?: unknown; activeTabId?: unknown };
      if (!MODES.includes(v.mode as WindowMode) || !Array.isArray(v.tabIds)) continue;
      const tabs = (v.tabIds as unknown[]).filter((t): t is string => typeof t === "string" && tabIds.includes(t) && !used.has(t));
      if (tabs.length === 0) continue;
      tabs.forEach((t) => used.add(t));
      const r = v.rect as Partial<Rect> | null | undefined;
      const rect = r && isNum(r.x) && isNum(r.y) && isNum(r.w) && isNum(r.h) && r.w > 0 && r.h > 0 ? { x: r.x, y: r.y, w: r.w, h: r.h } : null;
      const active = typeof v.activeTabId === "string" && tabs.includes(v.activeTabId) ? v.activeTabId : tabs[tabs.length - 1];
      windows[id] = { id, mode: v.mode as WindowMode, rect, tabIds: tabs, activeTabId: active };
    }
    const listed = Array.isArray(data.order) ? data.order.filter((id): id is string => typeof id === "string" && id in windows) : [];
    const order = [...new Set([...Object.keys(windows).filter((id) => !listed.includes(id)), ...listed])];
    return { windows, order };
  } catch {
    return EMPTY_WINDOWS;
  }
}

export function serializeWindows(state: WindowsState): string {
  return JSON.stringify(state);
}

export const windowsStorageKey = (tabsStorageKey: string) => `${tabsStorageKey}:windows:v2`;

// ---- Voltar (histórico próprio de cada aba) ----
// O histórico do navegador é compartilhado entre a moldura e todos os quadros:
// history.back() dentro de uma aba poderia voltar outra.

export const HISTORY_LIMIT = 50;

export function pushRoute(stack: readonly string[], route: string): string[] {
  if (stack[stack.length - 1] === route) return [...stack];
  return [...stack, route].slice(-HISTORY_LIMIT);
}

export function popRoute(stack: readonly string[]): { stack: string[]; route: string | null } {
  if (stack.length < 2) return { stack: [...stack], route: null };
  const next = stack.slice(0, -1);
  return { stack: next, route: next[next.length - 1] };
}

// ---- Trilha (breadcrumb) no lugar da barra de endereço ----

export type Crumb = { label: string; href: string | null };

const SEGMENT_LABELS: Record<string, string> = {
  novo: "Novo cadastro",
  nova: "Novo cadastro",
  editar: "Editar",
  candidaturas: "Candidatura",
  curriculo: "Currículo",
  analise: "Análise",
  disc: "DISC",
  quiz: "Teste de conhecimento",
  solicitacoes: "Solicitações",
};
const isId = (segment: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) || /^\d+$/.test(segment);
const humanize = (segment: string) => {
  const text = decodeURIComponent(segment).replace(/[-_]+/g, " ").trim();
  return text ? text[0].toUpperCase() + text.slice(1) : segment;
};

// Módulo › Tela › subpáginas. Tela e subpáginas levam ao endereço delas; o
// módulo é só rótulo; a última etapa (onde a pessoa está) não tem link. Um
// identificador vira "Detalhe" (ou junta com a palavra de antes:
// .../candidaturas/<id> = "Candidatura").
export function windowCrumbs(route: string, modules: RailNavModule[]): Crumb[] {
  const [beforeHash] = route.split("#", 1);
  const [pathname, search = ""] = beforeHash.split("?", 2);
  const active = activeRailLink(pathname, search, modules);
  if (!active) return [{ label: humanize(pathname.split("/").filter(Boolean).pop() ?? "Início"), href: null }];
  const navModule = modules.find((m) => m.id === active.moduleId)!;
  const link = navModule.links.find((l) => l.id === active.linkId)!;
  const crumbs: Crumb[] = [];
  if (navModule.name !== link.name) crumbs.push({ label: navModule.name, href: null });
  crumbs.push({ label: link.name, href: link.href });

  const base = link.href.split("?", 1)[0].replace(/\/+$/, "");
  const rest = pathname.replace(/\/+$/, "").slice(base.length).split("/").filter(Boolean);
  let path = base;
  for (let i = 0; i < rest.length; i++) {
    const segment = rest[i];
    path += `/${segment}`;
    const next = rest[i + 1];
    if (!isId(segment) && next && isId(next) && SEGMENT_LABELS[segment]) {
      path += `/${next}`;
      crumbs.push({ label: SEGMENT_LABELS[segment], href: path });
      i++;
      continue;
    }
    crumbs.push({ label: isId(segment) ? "Detalhe" : SEGMENT_LABELS[segment] ?? humanize(segment), href: path });
  }
  crumbs[crumbs.length - 1] = { ...crumbs[crumbs.length - 1], href: null };
  return crumbs;
}

// ---- Alternar janelas (Alt+Q, como o Alt+Tab — pedido de 2026-10-30) ----
// O Alt+Tab é do Windows (nunca chega ao navegador); o Alt+Q (a tecla ao lado
// do Tab) faz o mesmo: segure Alt, toque Q para passar, solte Alt para ir.
// Com 2+ janelas, alterna entre janelas (a da frente primeiro); com uma só,
// entre as abas dela.
export type SwitcherItem = { key: string; tabId: string; windowId: string; tabCount: number; mode: WindowMode };

export function switcherItems(state: WindowsState): SwitcherItem[] {
  const front = [...state.order].reverse().map((id) => state.windows[id]).filter(Boolean);
  if (front.length >= 2) {
    return front.filter((w) => w.activeTabId).map((w) => ({ key: w.id, tabId: w.activeTabId!, windowId: w.id, tabCount: w.tabIds.length, mode: w.mode }));
  }
  const only = front[0];
  if (!only) return [];
  // Uma janela só: a aba ativa primeiro, depois as outras na ordem da janela.
  const tabs = only.activeTabId ? [only.activeTabId, ...only.tabIds.filter((id) => id !== only.activeTabId)] : only.tabIds;
  return tabs.map((tabId) => ({ key: tabId, tabId, windowId: only.id, tabCount: only.tabIds.length, mode: only.mode }));
}

// Próximo item (Q) ou anterior (Shift+Q), dando a volta.
export function stepSwitcher(index: number, count: number, direction: 1 | -1): number {
  if (count <= 0) return 0;
  return (((index + direction) % count) + count) % count;
}
