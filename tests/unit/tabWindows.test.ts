import { describe, expect, it } from "vitest";
import {
  EMPTY_WINDOWS, HISTORY_LIMIT, WINDOW_MIN, bringToFront, clampRect, contentRect, defaultFreeRect, frontWindow, keyAction,
  layoutRect, moveRect, moveTabTo, parseWindows, popRoute, pushRoute, rectUnderPointer, resizeRect, serializeWindows,
  setFreeRect, snapTo, snapZone, stepSwitcher, switcherItems, syncTabs, toggleMaximize, windowCrumbs, windowOfTab,
  type BrowserWindow, type WindowsState,
} from "@/lib/navigation/tabWindows";
import type { RailNavModule } from "@/lib/navigation/railNavigation";

const area = { w: 1600, h: 800 };
let n = 0;
const ids = () => `w${++n}`;
const win = (id: string, tabIds: string[], over: Partial<BrowserWindow> = {}): BrowserWindow => ({ id, mode: "max", rect: null, tabIds, activeTabId: tabIds[tabIds.length - 1] ?? null, ...over });
const state = (...wins: BrowserWindow[]): WindowsState => ({ windows: Object.fromEntries(wins.map((w) => [w.id, w])), order: wins.map((w) => w.id) });

const icon = () => null;
const modules = [
  { id: "pessoas", name: "Pessoas", description: "", icon, group: 2, links: [{ id: "colaboradores", name: "Colaboradores", href: "/colaboradores" }] },
  { id: "recrutamento", name: "Recrutamento", description: "", icon, group: 3, links: [{ id: "vagas", name: "Vagas", href: "/recrutamento/vagas" }] },
  { id: "agenda", name: "Agenda", description: "", icon, group: 1, links: [{ id: "agenda", name: "Agenda", href: "/agenda" }] },
  { id: "configuracoes", name: "Parametrização", description: "", icon, group: "footer", links: [{ id: "configuracoes-empresa", name: "Dados da empresa", href: "/configuracoes?aba=empresa" }] },
] as unknown as RailNavModule[];

describe("abas dentro das janelas (como no navegador)", () => {
  it("todas as abas começam numa janela só, maximizada", () => {
    let s = syncTabs(EMPTY_WINDOWS, ["a"], "a", ids);
    s = syncTabs(s, ["a", "b"], "b", ids);
    expect(Object.keys(s.windows)).toHaveLength(1);
    expect(frontWindow(s)).toMatchObject({ mode: "max", tabIds: ["a", "b"], activeTabId: "b" });
  });
  it("aba nova entra na janela da frente; ativar uma aba traz a janela dela", () => {
    let s = state(win("w1", ["a"]), win("w2", ["b"], { mode: "right" }));
    s = syncTabs(s, ["a", "b", "c"], "c", ids);
    expect(windowOfTab(s, "c")?.id).toBe("w2");
    s = syncTabs(s, ["a", "b", "c"], "a", ids);
    expect(frontWindow(s)?.id).toBe("w1");
  });
  it("fechar a última aba de uma janela remove a janela", () => {
    const s = syncTabs(state(win("w1", ["a"]), win("w2", ["b"])), ["a"], "a", ids);
    expect(Object.keys(s.windows)).toEqual(["w1"]);
    expect(s.order).toEqual(["w1"]);
  });
  it("arrastar uma aba para fora abre uma janela nova; soltar noutra faixa move a aba", () => {
    let s = state(win("w1", ["a", "b"]));
    s = moveTabTo(s, "b", { newId: "w2", mode: "free", rect: { x: 10, y: 10, w: 600, h: 400 } });
    expect(s.windows.w1.tabIds).toEqual(["a"]);
    expect(s.windows.w2).toMatchObject({ tabIds: ["b"], activeTabId: "b", mode: "free" });
    expect(frontWindow(s)?.id).toBe("w2");
    s = moveTabTo(s, "b", { windowId: "w1" });
    expect(s.windows.w2).toBeUndefined();
    expect(s.windows.w1).toMatchObject({ tabIds: ["a", "b"], activeTabId: "b" });
  });
  it("aba única arrastada para fora: a própria janela muda de lugar", () => {
    const s = moveTabTo(state(win("w1", ["a"])), "a", { newId: "w9", mode: "free", rect: { x: 5, y: 5, w: 500, h: 400 } });
    expect(Object.keys(s.windows)).toEqual(["w1"]);
    expect(s.windows.w1).toMatchObject({ mode: "free", rect: { x: 5, y: 5, w: 500, h: 400 } });
  });
});

describe("maximizar, encaixar e teclado", () => {
  it("restaurar e maximizar alternam e lembram a posição flutuante", () => {
    let s = setFreeRect(state(win("w1", ["a"])), "w1", { x: 10, y: 10, w: 500, h: 400 });
    s = toggleMaximize(s, "w1");
    expect(s.windows.w1).toMatchObject({ mode: "max", rect: { x: 10, y: 10, w: 500, h: 400 } });
    expect(toggleMaximize(s, "w1").windows.w1.mode).toBe("free");
  });
  it("encaixar na metade ocupada manda a outra janela para a outra metade", () => {
    const s = snapTo(state(win("w1", ["a"], { mode: "left" }), win("w2", ["b"])), "w2", "left");
    expect([s.windows.w2.mode, s.windows.w1.mode]).toEqual(["left", "right"]);
    expect(s.order).toEqual(["w1", "w2"]);
  });
  it("Alt+Shift+setas", () => {
    const s = state(win("w1", ["a"]));
    expect(keyAction(s, "w1", "ArrowLeft")!.windows.w1.mode).toBe("left");
    expect(keyAction(s, "w1", "ArrowDown")!.windows.w1.mode).toBe("free");
    expect(keyAction(state(win("w1", ["a"], { mode: "free" })), "w1", "ArrowDown")).toBeNull();
    expect(keyAction(s, "w1", "Enter")).toBeNull();
  });
  it("trazer para a frente", () => {
    expect(bringToFront(state(win("w1", ["a"]), win("w2", ["b"])), "w1").order).toEqual(["w2", "w1"]);
  });
});

describe("geometria", () => {
  it("maximizada ocupa a área; encaixadas, cada metade", () => {
    expect(layoutRect({ mode: "max", rect: null }, area)).toEqual({ x: 0, y: 0, w: 1600, h: 800 });
    expect(layoutRect({ mode: "right", rect: null }, { w: 1601, h: 800 })).toEqual({ x: 801, y: 0, w: 800, h: 800 });
  });
  it("a página fica abaixo da moldura (abas + barra), sem cobrir as bordas", () => {
    expect(contentRect("max", { x: 0, y: 0, w: 1600, h: 800 }, 76)).toEqual({ x: 0, y: 76, w: 1600, h: 724 });
    expect(contentRect("free", { x: 100, y: 50, w: 600, h: 400 }, 76)).toEqual({ x: 101, y: 127, w: 598, h: 322 });
    expect(contentRect("left", { x: 0, y: 0, w: 800, h: 800 }, 76).w).toBe(799);
  });
  it("flutuante padrão em cascata; nunca sai da área nem fica menor que o mínimo", () => {
    expect(defaultFreeRect(area, 1).x - defaultFreeRect(area, 0).x).toBe(28);
    expect(clampRect({ x: -50, y: 900, w: 100, h: 100 }, area)).toEqual({ x: 0, y: 800 - WINDOW_MIN.h, w: WINDOW_MIN.w, h: WINDOW_MIN.h });
    expect(moveRect({ x: 100, y: 100, w: 500, h: 400 }, 5000, 5000, area)).toEqual({ x: 1100, y: 400, w: 500, h: 400 });
  });
  it("redimensionar mantém o lado oposto parado", () => {
    const start = { x: 200, y: 100, w: 600, h: 400 };
    expect(resizeRect(start, "w", -100, 0, area)).toEqual({ x: 100, y: 100, w: 700, h: 400 });
    expect(resizeRect(start, "se", 50, 60, area)).toEqual({ x: 200, y: 100, w: 650, h: 460 });
  });
  it("encaixe ao arrastar e soltar a janela maximizada sob o ponteiro", () => {
    expect([snapZone({ x: 700, y: 3 }, area), snapZone({ x: 4, y: 300 }, area), snapZone({ x: 1598, y: 300 }, area), snapZone({ x: 700, y: 300 }, area)]).toEqual(["max", "left", "right", null]);
    expect(rectUnderPointer({ rect: { x: 0, y: 0, w: 800, h: 500 } }, { x: 0, y: 0, w: 1600, h: 800 }, { x: 800, y: 10 }, 10, area)).toEqual({ x: 400, y: 0, w: 800, h: 500 });
  });
});

describe("sessão", () => {
  it("guarda janelas, abas, modo e posição; descarta o que não confere", () => {
    const s = state(win("w1", ["a"], { mode: "left" }), win("w2", ["b", "c"], { mode: "free", rect: { x: 1, y: 2, w: 500, h: 400 }, activeTabId: "b" }));
    expect(parseWindows(serializeWindows(s), ["a", "b", "c"])).toEqual(s);
    const raw = JSON.stringify({ windows: { w1: { mode: "voar", tabIds: ["a"] }, w2: { mode: "max", tabIds: ["zz", "b"], activeTabId: "zz" }, w3: { mode: "max", tabIds: ["b"] } }, order: ["w3", "w2"] });
    expect(parseWindows(raw, ["a", "b"])).toEqual({ windows: { w2: win("w2", ["b"]) }, order: ["w2"] });
    expect(parseWindows("{quebrado", ["a"])).toEqual(EMPTY_WINDOWS);
  });
});

describe("voltar e trilha", () => {
  it("histórico próprio de cada aba", () => {
    let stack = pushRoute(pushRoute(pushRoute([], "/a"), "/a"), "/b");
    expect(stack).toEqual(["/a", "/b"]);
    expect(popRoute(stack)).toEqual({ stack: ["/a"], route: "/a" });
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) stack = pushRoute(stack, `/r${i}`);
    expect(stack).toHaveLength(HISTORY_LIMIT);
  });
  it("trilha: módulo › tela › subpáginas, a etapa atual sem link", () => {
    const id = "2b0c2a8e-1d2f-4c3b-9a8e-0f1e2d3c4b5a";
    expect(windowCrumbs("/colaboradores", modules)).toEqual([{ label: "Pessoas", href: null }, { label: "Colaboradores", href: null }]);
    expect(windowCrumbs(`/colaboradores/${id}/editar`, modules)).toEqual([
      { label: "Pessoas", href: null }, { label: "Colaboradores", href: "/colaboradores" }, { label: "Detalhe", href: `/colaboradores/${id}` }, { label: "Editar", href: null },
    ]);
    expect(windowCrumbs(`/recrutamento/vagas/${id}/candidaturas/${id}`, modules).map((c) => c.label)).toEqual(["Recrutamento", "Vagas", "Detalhe", "Candidatura"]);
    expect(windowCrumbs("/agenda?data=2026-10-29", modules)).toEqual([{ label: "Agenda", href: null }]);
    expect(windowCrumbs("/configuracoes?aba=empresa", modules).map((c) => c.label)).toEqual(["Parametrização", "Dados da empresa"]);
  });
});

describe("alternar janelas (Alt+Q)", () => {
  it("com várias janelas: a da frente primeiro, cada uma pela aba ativa", () => {
    const s = state(win("w1", ["a", "b"], { activeTabId: "a" }), win("w2", ["c"]));
    expect(switcherItems(s).map((i) => [i.windowId, i.tabId, i.tabCount])).toEqual([["w2", "c", 1], ["w1", "a", 2]]);
  });
  it("com uma janela só: as abas dela, a ativa primeiro", () => {
    expect(switcherItems(state(win("w1", ["a", "b", "c"], { activeTabId: "b" }))).map((i) => i.tabId)).toEqual(["b", "a", "c"]);
    expect(switcherItems(EMPTY_WINDOWS)).toEqual([]);
  });
  it("Q passa para o próximo e dá a volta; Shift+Q volta", () => {
    expect([stepSwitcher(0, 3, 1), stepSwitcher(2, 3, 1), stepSwitcher(0, 3, -1), stepSwitcher(0, 0, 1)]).toEqual([1, 0, 2, 0]);
  });
});
