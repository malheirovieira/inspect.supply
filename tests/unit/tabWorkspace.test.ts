import { describe, expect, it } from "vitest";
import { newsSessionKey, readTabFrameMessage, TAB_FRAME_CHANNEL, tabFrameSrc, workspaceRoute } from "@/lib/navigation/tabWorkspace";
import { EMPTY_TABS, visitRoute } from "@/lib/navigation/openTabs";

describe("documentos persistentes das abas", () => {
  const origin = "https://talent.example";
  it("aceita rotas da aplicação e remove os parâmetros internos sem perder a busca em memória", () => {
    expect(workspaceRoute(`${origin}/colaboradores?q=Maria&__supply_tab=1&_rsc=abc#dados`, origin)).toBe("/colaboradores?q=Maria#dados");
    expect(tabFrameSrc("/recrutamento/vagas?status=abertas#lista")).toBe("/recrutamento/vagas?status=abertas&__supply_tab=1#lista");
  });
  it.each(["https://outro.example/colaboradores", "//outro.example/", "javascript:alert(1)", "/\\outro.example/", "/colaboradores\u0000", 123, null])("recusa navegação inválida: %s", (route) => {
    expect(workspaceRoute(route, origin)).toBeNull();
  });
  it("ignora mensagens de outro protocolo e campos com tipo incorreto", () => {
    expect(readTabFrameMessage({ channel: "outro", type: "navigate", route: "/equipe" })).toBeNull();
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "dirty", dirty: "true" })).toBeNull();
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "workspace", state: { tabs: [{}], activeId: null } })).toBeNull();
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "dirty", dirty: true })).toMatchObject({ type: "dirty", dirty: true });
    // Clique dentro da aba (fecha os menus abertos do topo).
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "pointerdown" })).toEqual({ channel: TAB_FRAME_CHANNEL, type: "pointerdown" });
    expect(readTabFrameMessage({ channel: "outro", type: "pointerdown" })).toBeNull();
    // Alternador (Alt+Q): só as ações conhecidas.
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "switcher", action: "next" })).toEqual({ channel: TAB_FRAME_CHANNEL, type: "switcher", action: "next" });
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "switcher", action: "fechar-tudo" })).toBeNull();
    // Atalho da janela: só as quatro setas.
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "window-key", key: "ArrowLeft" })).toEqual({ channel: TAB_FRAME_CHANNEL, type: "window-key", key: "ArrowLeft" });
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "window-key", key: "Delete" })).toBeNull();
    // O Esc do antigo "maximizar tudo" saiu junto com ele.
    expect(readTabFrameMessage({ channel: TAB_FRAME_CHANNEL, type: "escape" })).toBeNull();
  });
  it("o workspace não descarta a nona tela nem outra aba com trabalho em andamento", () => {
    let state = EMPTY_TABS;
    for (let n = 0; n < 12; n++) state = visitRoute(state, { id: `tela-${n}`, label: `Tela ${n}`, icon: "pessoas" }, `/tela-${n}`, n, Infinity);
    expect(state.tabs).toHaveLength(12);
    expect(state.tabs[0].id).toBe("tela-0");
  });
  it("Talent News tem um ciclo independente para cada login, empresa e usuário", () => {
    expect(newsSessionKey("talent:open-tabs:empresa:usuario", "login-1")).not.toBe(newsSessionKey("talent:open-tabs:empresa:usuario", "login-2"));
  });
});
