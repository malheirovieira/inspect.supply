// Estado de trabalho fica somente na memória de cada aba. Nunca gravar
// campos, anexos ou respostas de formulários no armazenamento do navegador.
export const TAB_FRAME_PARAM = "__supply_tab";
export const TAB_FRAME_CHANNEL = "supply:workspace:v1";
export const NEWS_TAB_ID = "novidades";
export const NEWS_ROUTE = "/novidades";

export function workspaceRoute(value: unknown, origin: string): string | null {
  if (typeof value !== "string" || value.length > 8192 || /[\\\u0000-\u001f]/.test(value)) return null;
  try {
    const url = new URL(value, origin);
    if (url.origin !== origin || !["http:", "https:"].includes(url.protocol)) return null;
    url.searchParams.delete(TAB_FRAME_PARAM);
    url.searchParams.delete("_rsc");
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function tabFrameSrc(route: string): string {
  const url = new URL(route, "https://workspace.invalid");
  url.searchParams.set(TAB_FRAME_PARAM, "1");
  return `${url.pathname}${url.search}${url.hash}`;
}

import type { TabsState } from "./openTabs";
import { WINDOW_KEYS } from "./tabWindows";

type WindowKey = (typeof WINDOW_KEYS)[number];
export const SWITCHER_ACTIONS = ["next", "prev", "commit", "cancel"] as const;
export type SwitcherAction = (typeof SWITCHER_ACTIONS)[number];
// Evento no documento da moldura que o alternador (WindowSwitcher) escuta.
export const WINDOW_SWITCHER_EVENT = "supply:window-switcher";

export type TabFrameMessage =
  | { channel: typeof TAB_FRAME_CHANNEL; type: "route" | "navigate"; route: string }
  | { channel: typeof TAB_FRAME_CHANNEL; type: "dirty"; dirty: boolean }
  // pointerdown: clique dentro da aba — a moldura fecha os menus abertos do
  // topo e traz a janela da aba para a frente.
  | { channel: typeof TAB_FRAME_CHANNEL; type: "search" | "ready" | "pointerdown" }
  // Alt+Shift+setas com o foco dentro da aba: encaixar/maximizar a janela.
  | { channel: typeof TAB_FRAME_CHANNEL; type: "window-key"; key: WindowKey }
  // Alt+Q com o foco dentro da aba (alternar janelas): próximo/anterior,
  // confirmar (soltou o Alt) ou cancelar (Esc).
  | { channel: typeof TAB_FRAME_CHANNEL; type: "switcher"; action: SwitcherAction }
  | { channel: typeof TAB_FRAME_CHANNEL; type: "workspace"; state: TabsState }
  | { channel: typeof TAB_FRAME_CHANNEL; type: "maju-unread"; unread: boolean };

export function readTabFrameMessage(value: unknown): TabFrameMessage | null {
  if (!value || typeof value !== "object") return null;
  const data = value as Record<string, unknown>;
  if (data.channel !== TAB_FRAME_CHANNEL) return null;
  if ((data.type === "route" || data.type === "navigate") && typeof data.route === "string") return { channel: TAB_FRAME_CHANNEL, type: data.type, route: data.route };
  if (data.type === "dirty" && typeof data.dirty === "boolean") return { channel: TAB_FRAME_CHANNEL, type: "dirty", dirty: data.dirty };
  if (data.type === "maju-unread" && typeof data.unread === "boolean") return { channel: TAB_FRAME_CHANNEL, type: "maju-unread", unread: data.unread };
  if (data.type === "workspace") {
    const state = data.state as TabsState | undefined;
    if (!state || !Array.isArray(state.tabs) || state.tabs.length > 1000 || (state.activeId !== null && typeof state.activeId !== "string")) return null;
    if (!state.tabs.every((tab) => tab && typeof tab.id === "string" && typeof tab.label === "string" && typeof tab.route === "string" && typeof tab.icon === "string" && typeof tab.openedAt === "number" && typeof tab.scrollTop === "number")) return null;
    return { channel: TAB_FRAME_CHANNEL, type: "workspace", state };
  }
  if (data.type === "switcher") return (SWITCHER_ACTIONS as readonly unknown[]).includes(data.action) ? { channel: TAB_FRAME_CHANNEL, type: "switcher", action: data.action as SwitcherAction } : null;
  if (data.type === "window-key") return (WINDOW_KEYS as readonly unknown[]).includes(data.key) ? { channel: TAB_FRAME_CHANNEL, type: "window-key", key: data.key as WindowKey } : null;
  return data.type === "search" || data.type === "ready" || data.type === "pointerdown" ? { channel: TAB_FRAME_CHANNEL, type: data.type } : null;
}

export const newsSessionKey = (storageKey: string, signedInAt: string) => `${storageKey}:welcome:${signedInAt}`;
