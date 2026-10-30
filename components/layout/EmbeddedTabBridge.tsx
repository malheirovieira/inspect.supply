"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams, useSelectedLayoutSegments } from "next/navigation";
import { tabForRoute, type RailNavModule } from "@/lib/navigation/railNavigation";
import { readTabFrameMessage, TAB_FRAME_CHANNEL, workspaceRoute } from "@/lib/navigation/tabWorkspace";
import { isModalSegmentActive, shouldTrackRoute } from "@/lib/navigation/modalRoute";
import { useLeaveGuard, useUnsavedState } from "./UnsavedChanges";
import { WINDOW_KEYS } from "@/lib/navigation/tabWindows";

// Link que abre a janela de cadastro/ficha (rota interceptada @modal) SOBRE a
// tela atual, mesmo sendo de outra tela do menu (ex.: "Ver ficha" na Admissão).
export const STAY_IN_TAB_ATTR = "data-stay-in-tab";

// Cada documento de trabalho mantém seu próprio roteador, formulários,
// anexos e operações. A comunicação aceita somente a moldura da mesma origem.
export function EmbeddedTabBridge({ modules }: { modules: RailNavModule[] }) {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? "";
  const router = useRouter();
  const guard = useLeaveGuard();
  const dirty = useUnsavedState();
  // Janela (rota interceptada) aberta: a aba continua na rota de baixo.
  const modalActive = isModalSegmentActive(useSelectedLayoutSegments("modal"));

  useEffect(() => {
    if (window.parent === window || !shouldTrackRoute(modalActive)) return;
    const route = workspaceRoute(window.location.href, window.location.origin);
    if (route) window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "route", route }, window.location.origin);
  }, [pathname, search, modalActive]);

  useEffect(() => {
    if (window.parent !== window) window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "dirty", dirty }, window.location.origin);
  }, [dirty]);

  useEffect(() => {
    if (window.parent === window) return;
    const origin = window.location.origin;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== window.parent) return;
      const data = readTabFrameMessage(event.data);
      if (data?.type !== "navigate") return;
      const route = workspaceRoute(data.route, origin);
      if (route) guard(() => router.push(route, { scroll: false }));
    };
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      // Abre a janela sobre esta tela (o Next intercepta a rota no slot @modal).
      if (anchor.closest(`[${STAY_IN_TAB_ATTR}]`)) return;
      const route = workspaceRoute(anchor.href, origin);
      if (!route) return;
      const target = tabForRoute(route, modules);
      const current = tabForRoute(window.location.pathname + window.location.search, modules);
      if ((target && target.id !== current?.id) || route === "/dashboard") {
        event.preventDefault();
        event.stopPropagation();
        window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "navigate", route }, origin);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "search" }, origin);
      }
      // Alt+Shift+setas (como Win+setas): encaixar, maximizar ou restaurar a
      // janela desta aba — a moldura aplica.
      if (event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey && (WINDOW_KEYS as readonly string[]).includes(event.key)) {
        event.preventDefault();
        window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "window-key", key: event.key }, origin);
      }
    };
    // Alt+Q (alternar janelas, como o Alt+Tab): a moldura mostra o alternador;
    // soltar o Alt confirma, Esc cancela. Só repassa — quem decide é a moldura.
    let switching = false;
    const send = (action: string) => window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "switcher", action }, origin);
    const onSwitchDown = (event: KeyboardEvent) => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyQ") {
        event.preventDefault();
        event.stopPropagation();
        switching = true;
        send(event.shiftKey ? "prev" : "next");
      } else if (switching && event.key === "Escape") {
        event.preventDefault();
        switching = false;
        send("cancel");
      }
    };
    const onSwitchUp = (event: KeyboardEvent) => {
      if (switching && event.key === "Alt") {
        switching = false;
        send("commit");
      }
    };
    // Clique dentro da aba não chega ao documento da moldura: avisa para os
    // menus abertos do topo (módulos, Parametrização, busca, sino) fecharem.
    const onPointerDown = () => window.parent.postMessage({ channel: TAB_FRAME_CHANNEL, type: "pointerdown" }, origin);
    window.addEventListener("message", onMessage);
    window.addEventListener("click", onClick, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onSwitchDown, true);
    window.addEventListener("keyup", onSwitchUp, true);
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("keydown", onSwitchDown, true);
      window.removeEventListener("keyup", onSwitchUp, true);
    };
  }, [modules, router, guard]);
  return null;
}
