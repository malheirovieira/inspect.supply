import { describe, expect, it } from "vitest";
import {
  EMPTY_TABS,
  TAB_LIMIT,
  closeAllTabs,
  closeTab,
  moveTab,
  restoreTabs,
  sanitizeRoute,
  serializeTabs,
  setTabScroll,
  visitRoute,
  type TabTarget,
  type TabsState,
} from "@/lib/navigation/openTabs";
import { tabForRoute, tabPath } from "@/lib/navigation/railNavigation";
import { testMenu } from "./helpers/testMenu";

const admin = testMenu("ADMIN");
const employee = testMenu("REQUESTER");
const resolveAdmin = (route: string) => tabForRoute(route, admin);
const t = (id: string, label = id, icon = "x"): TabTarget => ({ id, label, icon });

// Abre as rotas em sequência, como o provedor faz a cada navegação.
function open(routes: string[], modules = admin, start: TabsState = EMPTY_TABS): TabsState {
  return routes.reduce((s, route, i) => visitRoute(s, tabForRoute(route, modules), route, i + 1), start);
}
const ids = (s: TabsState) => s.tabs.map((tab) => tab.id);

describe("tabForRoute — tela de cada rota", () => {
  it.each([
    ["/produtos", "produtos", "Produtos", "cadastros"],
    ["/produtos/123/editar", "produtos", "Produtos", "cadastros"],
    ["/produtos/novo", "produtos", "Produtos", "cadastros"],
    ["/fornecedores/abc", "fornecedores", "Fornecedores", "cadastros"],
    ["/compras/pedidos/novo", "pedidos", "Pedidos de compra", "compras"],
    ["/compras/cotacoes/c1", "cotacoes", "Cotações", "compras"],
    // Parametrização é UMA aba só, qualquer que seja a seção.
    ["/configuracoes?aba=empresa", "configuracoes", "Parametrização", "configuracoes"],
    ["/configuracoes?aba=empresa#endereco", "configuracoes", "Parametrização", "configuracoes"],
  ])("%s → %s", (route, id, label, icon) => {
    expect(tabForRoute(route, admin)).toEqual({ id, label, icon });
  });

  it("Requisitante: não vê cadastros, compras nem a Parametrização", () => {
    expect(tabForRoute("/produtos", employee)).toBeNull();
    expect(tabForRoute("/compras/pedidos", employee)).toBeNull();
    expect(tabForRoute("/configuracoes?aba=empresa", employee)).toBeNull();
  });

  it("tela \"Em breve\" vira aba com o nome da tela", () => {
    expect(tabForRoute("/em-breve/requisicoes", employee)).toEqual({ id: "em-breve-requisicoes", label: "Requisições", icon: "requisicoes" });
  });

  it("Supply News vira aba; a Home não", () => {
    expect(tabForRoute("/novidades", admin)).toEqual({ id: "novidades", label: "Supply News", icon: "novidades" });
    expect(tabForRoute("/dashboard", employee)).toBeNull();
  });

  it.each(["/dashboard", "/modulos/compras", "/nao-existe"])("%s não vira aba", (route) => {
    expect(tabForRoute(route, admin)).toBeNull();
  });

  it("dica com o caminho Módulo › Tela", () => {
    expect(tabPath({ label: "Pedidos de compra", icon: "compras" }, admin)).toBe("Compras › Pedidos de compra");
    expect(tabPath({ label: "Supply News", icon: "novidades" }, admin)).toBe("Supply News");
  });
});

describe("visitRoute — abrir e ativar", () => {
  it("cria a aba à direita da ativa", () => {
    let s = open(["/produtos", "/compras/pedidos", "/compras/cotacoes"]);
    expect(ids(s)).toEqual(["produtos", "pedidos", "cotacoes"]);
    s = visitRoute({ ...s, activeId: "produtos" }, resolveAdmin("/fornecedores"), "/fornecedores", 9);
    expect(ids(s)).toEqual(["produtos", "fornecedores", "pedidos", "cotacoes"]);
    expect(s.activeId).toBe("fornecedores");
  });

  it("tela que já tem aba: ativa e atualiza a rota (sem criar outra), rótulo continua o da tela", () => {
    let s = open(["/compras/pedidos", "/produtos"]);
    s = visitRoute(s, resolveAdmin("/compras/pedidos/p1/itens/a1"), "/compras/pedidos/p1/itens/a1", 5);
    expect(ids(s)).toEqual(["pedidos", "produtos"]);
    expect(s.activeId).toBe("pedidos");
    expect(s.tabs[0]).toMatchObject({ route: "/compras/pedidos/p1/itens/a1", label: "Pedidos de compra" });
  });

  it("Configurações é uma aba só; a aba interna muda a rota", () => {
    const s = open(["/configuracoes?aba=empresa", "/configuracoes?aba=empresa"]);
    expect(ids(s)).toEqual(["configuracoes"]);
    expect(s.tabs[0].route).toBe("/configuracoes?aba=empresa");
  });

  it("Home e rotas fora do menu não criam aba e deixam nenhuma ativa", () => {
    const s = open(["/produtos", "/dashboard"]);
    expect(ids(s)).toEqual(["produtos"]);
    expect(s.activeId).toBeNull();
    expect(open(["/produtos", "/modulos/compras"]).activeId).toBeNull();
  });

  it(`limite de ${TAB_LIMIT}: ao abrir a 9ª, fecha a mais antiga que não seja a ativa`, () => {
    const base: TabsState = {
      tabs: Array.from({ length: TAB_LIMIT }, (_, i) => ({ id: `a${i}`, route: `/a${i}`, label: `A${i}`, icon: "x", scrollTop: 0, openedAt: 100 + i })),
      activeId: "a0", // a mais antiga é a ativa: não pode sair
    };
    const s = visitRoute(base, t("novo"), "/novo", 999);
    expect(s.tabs).toHaveLength(TAB_LIMIT);
    expect(ids(s)).not.toContain("a1");
    expect(ids(s)).toContain("a0");
    expect(ids(s)[1]).toBe("novo");
  });
});

describe("closeTab / closeAllTabs", () => {
  const s = open(["/produtos", "/compras/pedidos", "/compras/cotacoes"]);

  it("fechar a ativa vai para a anterior", () => {
    const r = closeTab(s, "cotacoes");
    expect(r.navigateTo).toBe("/compras/pedidos");
    expect(r.state.activeId).toBe("pedidos");
  });
  it("fechar a primeira ativa vai para a seguinte", () => {
    const r = closeTab({ ...s, activeId: "produtos" }, "produtos");
    expect(r.navigateTo).toBe("/compras/pedidos");
    expect(r.state.activeId).toBe("pedidos");
  });
  it("fechar uma aba NÃO ativa não navega", () => {
    const r = closeTab(s, "produtos");
    expect(r.navigateTo).toBeNull();
    expect(r.state.activeId).toBe("cotacoes");
    expect(ids(r.state)).toEqual(["pedidos", "cotacoes"]);
  });
  it("fechar a última vai para /dashboard", () => {
    const one = open(["/compras/cotacoes"]);
    expect(closeTab(one, "cotacoes")).toEqual({ state: EMPTY_TABS, navigateTo: "/dashboard" });
  });
  it("Fechar todas vai para /dashboard", () => {
    expect(closeAllTabs()).toEqual({ state: EMPTY_TABS, navigateTo: "/dashboard" });
  });
  it("reordenar: leva a aba para a posição, sem mudar a ativa", () => {
    expect(ids(moveTab(s, "cotacoes", 0))).toEqual(["cotacoes", "produtos", "pedidos"]);
    expect(ids(moveTab(s, "produtos", 2))).toEqual(["pedidos", "cotacoes", "produtos"]);
    expect(moveTab(s, "produtos", 99).tabs.at(-1)?.id).toBe("produtos");
    expect(moveTab(s, "cotacoes", 0).activeId).toBe("cotacoes");
    expect(moveTab(s, "nao-existe", 0)).toBe(s);
    expect(moveTab(s, "pedidos", 1)).toBe(s);
  });
  it("guarda a rolagem por aba", () => {
    expect(setTabScroll(s, "pedidos", 420.6).tabs.find((tab) => tab.id === "pedidos")?.scrollTop).toBe(421);
  });
});

describe("storage — nada de texto livre", () => {
  it("descarta q, busca e qualquer texto; mantém só parâmetros da lista fechada", () => {
    expect(sanitizeRoute("/produtos?q=Maria%20Silva&status=active&cpf=52998224725&busca=x")).toBe("/produtos?status=active");
    expect(sanitizeRoute("/compras/pedidos/p1?tab=candidatos&view=lista&q=joao")).toBe("/compras/pedidos/p1?tab=candidatos&view=lista");
    expect(sanitizeRoute("/configuracoes?aba=empresa#endereco")).toBe("/configuracoes?aba=empresa#endereco");
  });
  it("valor com espaço ou acento numa chave permitida também sai", () => {
    expect(sanitizeRoute("/produtos?status=Maria Silva")).toBe("/produtos");
    expect(sanitizeRoute("/x#texto livre")).toBe("/x");
  });
  it("q=..., CPF e nome nunca chegam ao storage, e o rótulo é o nome da tela", () => {
    let s = open(["/produtos?q=Maria%20Silva&status=active"]);
    s = visitRoute(s, resolveAdmin("/produtos/u1/editar?q=529.982.247-25"), "/produtos/u1/editar?q=529.982.247-25", 2);
    const raw = serializeTabs(s);
    expect(raw).not.toMatch(/q=|Maria|Silva|529|982|247/);
    expect(JSON.parse(raw).tabs[0]).toEqual({ id: "produtos", route: "/produtos/u1/editar", label: "Produtos", icon: "cadastros", scrollTop: 0, openedAt: 1 });
  });
  it("só os campos permitidos vão para o storage", () => {
    const withExtra = { ...open(["/compras/cotacoes"]), extra: "x" } as TabsState;
    (withExtra.tabs[0] as unknown as Record<string, unknown>).nome = "Fulano";
    expect(Object.keys(JSON.parse(serializeTabs(withExtra)).tabs[0]).sort()).toEqual(["icon", "id", "label", "openedAt", "route", "scrollTop"]);
  });
});

describe("restoreTabs", () => {
  const saved = serializeTabs(setTabScroll(open(["/produtos", "/compras/pedidos?tab=x", "/configuracoes?aba=empresa"]), "pedidos", 300));

  it("volta as abas (recarregar a página)", () => {
    const s = restoreTabs(saved, resolveAdmin);
    expect(ids(s)).toEqual(["produtos", "pedidos", "configuracoes"]);
    expect(s.activeId).toBe("configuracoes");
    expect(s.tabs[1].scrollTop).toBe(300);
  });

  it("descarta abas que não existem no menu do usuário atual (perfil mudou)", () => {
    const s = restoreTabs(saved, (route) => tabForRoute(route, employee));
    expect(s).toEqual(EMPTY_TABS);
    // Comprador: as telas de compras ficam; a Parametrização (só ADMIN) some.
    const buyer = restoreTabs(saved, (route) => tabForRoute(route, testMenu("BUYER")));
    expect(ids(buyer)).toEqual(["produtos", "pedidos"]);
  });

  it("descarta aba cuja identidade não bate com a rota e rótulo adulterado", () => {
    const raw = JSON.stringify({ v: 1, activeId: "pedidos", tabs: [
      { id: "pedidos", route: "/produtos", label: "Pedidos de compra", icon: "compras", scrollTop: 0, openedAt: 1 },
      { id: "produtos", route: "/produtos?q=Maria", label: "Maria Silva", icon: "cadastros", scrollTop: 0, openedAt: 2 },
    ] });
    const s = restoreTabs(raw, resolveAdmin);
    expect(s.tabs).toEqual([{ id: "produtos", route: "/produtos", label: "Produtos", icon: "cadastros", scrollTop: 0, openedAt: 2 }]);
    expect(s.activeId).toBeNull();
  });

  it.each([null, "", "{", "[]", JSON.stringify({ v: 2, tabs: [] }), JSON.stringify({ v: 1, tabs: "x" })])("dado vazio, corrompido ou de outra versão (%j) = sem abas", (raw) => {
    expect(restoreTabs(raw, resolveAdmin)).toEqual(EMPTY_TABS);
  });
});
