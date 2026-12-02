import { describe, expect, it } from "vitest";
import { railModules, activeRailLink, tabForRoute } from "@/lib/navigation/railNavigation";
import { topNavModel } from "@/lib/navigation/topNavigation";
import { searchScreens } from "@/lib/navigation/searchScreens";
import { SOON_FEATURES, findSoonFeature, soonHref } from "@/lib/config/soonFeatures";
import { RAIL_MODULES, ROLES } from "@/lib/config/supplyModules";

const ids = (role: string) => railModules({ role }).map((m) => m.id);

describe("menu do Supply por papel", () => {
  it("administrador vê todos os módulos, com a Parametrização no fim", () => {
    expect(ids("ADMIN")).toEqual(["inicio", "novidades", "agenda", "assistente", "gestao", "fornecedores", "compras", "estoque", "logistica", "configuracoes"]);
  });

  it("comprador não vê a Parametrização", () => {
    expect(ids("BUYER")).toEqual(["inicio", "novidades", "agenda", "assistente", "gestao", "fornecedores", "compras", "estoque", "logistica"]);
  });

  it("requisitante vê Início, Supply News, Agenda, Assistente e as próprias telas de Compras", () => {
    expect(ids("REQUESTER")).toEqual(["inicio", "novidades", "agenda", "assistente", "compras"]);
    const compras = railModules({ role: "REQUESTER" }).find((m) => m.id === "compras")!;
    expect(compras.links.map((l) => l.name)).toEqual(["Requisições", "Aprovações"]);
    expect(compras.links.every((l) => !l.soon)).toBe(true);
    expect(tabForRoute("/compras/aprovacoes?editar=x", [compras])).toEqual({ id: "aprovacoes", label: "Aprovações", icon: "compras" });
  });

  it("sem papel conhecido, nenhum módulo", () => {
    expect(ids("")).toEqual([]);
    expect(ids("HR")).toEqual([]);
  });

  it("telas planejadas aparecem como \"Em breve\" e abrem /em-breve/<slug>", () => {
    const estoque = railModules({ role: "ADMIN" }).find((m) => m.id === "estoque")!;
    expect(estoque.links[0]).toMatchObject({ name: "Produtos e serviços", href: "/estoque/produtos" });
    expect(estoque.links.slice(1).every((l) => l.soon)).toBe(true);
    expect(estoque.links.map((l) => l.href)).toContain(soonHref("unidades"));
    expect(findSoonFeature("unidades")?.name).toBe("Unidades de medida");
    expect(findSoonFeature("produtos")).toBeNull();
    expect(findSoonFeature("nao-existe")).toBeNull();
  });

  it("todo item planejado aponta para um módulo existente e papéis válidos", () => {
    const modules = new Set(RAIL_MODULES.map((m) => m.id));
    for (const f of SOON_FEATURES) {
      expect(modules.has(f.rail)).toBe(true);
      expect(f.roles.every((r) => (ROLES as readonly string[]).includes(r))).toBe(true);
    }
    expect(new Set(SOON_FEATURES.map((f) => f.slug)).size).toBe(SOON_FEATURES.length);
  });

  it("a lista de fornecedores aparece como Lista no menu e Fornecedores na aba", () => {
    const admin = railModules({ role: "ADMIN" });
    expect(admin.find((m) => m.id === "fornecedores")!.links[0]).toMatchObject({ name: "Lista", href: "/fornecedores" });
    expect(tabForRoute("/fornecedores", admin)).toEqual({ id: "fornecedores", label: "Fornecedores", icon: "fornecedores" });
  });

  it("Gestão: telas prontas no design ficam sem o selo, mas ainda abrem Em desenvolvimento", () => {
    const gestao = railModules({ role: "ADMIN" }).find((m) => m.id === "gestao")!;
    expect(gestao.links).toHaveLength(9);
    expect(gestao.links[0]).toMatchObject({ name: "Indicadores", soon: true, quiet: true });
    expect(gestao.links[2].quiet).toBeUndefined();
  });

  it("Parametrização tem Dados da empresa, Usuários, Empresas do grupo e Setores", () => {
    const config = railModules({ role: "ADMIN" }).find((m) => m.id === "configuracoes")!;
    expect(config.links.filter((l) => !l.soon).map((l) => l.name)).toEqual(["Dados da empresa", "Usuários e acesso", "Empresas do grupo", "Setores e permissões"]);
    expect(activeRailLink("/configuracoes", "aba=setores", railModules({ role: "ADMIN" }))).toEqual({ moduleId: "configuracoes", linkId: "configuracoes-setores" });
  });

  it("Parametrização acende pela rota da aba", () => {
    expect(activeRailLink("/configuracoes", "aba=empresa", railModules({ role: "ADMIN" }))).toEqual({ moduleId: "configuracoes", linkId: "configuracoes-empresa" });
  });
});

describe("barra de módulos", () => {
  it("Início, Agenda e Assistente fixos à esquerda; Supply News fora do menu; Parametrização por último", () => {
    const model = topNavModel(railModules({ role: "ADMIN" }));
    expect(model.fixed.map((e) => e.module.id)).toEqual(["inicio", "agenda", "assistente"]);
    expect(model.scrolling.map((e) => e.module.id)).toEqual(["gestao", "fornecedores", "compras", "estoque", "logistica", "configuracoes"]);
    expect(model.scrolling.every((e) => e.kind === "menu")).toBe(true);
    expect(model.fixed[0]).toMatchObject({ kind: "link", href: "/dashboard" });
  });
});

describe("busca de telas", () => {
  const admin = railModules({ role: "ADMIN" });

  it("acha sem acento e sem diferença de maiúsculas", () => {
    expect(searchScreens("COTACAO", admin).map((r) => r.label)).toEqual(["Cotações"]);
    expect(searchScreens("categorias", admin)[0]).toMatchObject({ label: "Categorias", module: "Fornecedores", soon: true });
  });

  it("nome da tela vale mais que módulo e descrição", () => {
    const labels = searchScreens("pedido", admin).map((r) => r.label);
    expect(labels[0]).toBe("Pedidos de compra");
  });

  it("várias palavras precisam aparecer todas", () => {
    expect(searchScreens("centros custo", admin).map((r) => r.label)).toEqual(["Centros de custo"]);
    expect(searchScreens("centros fornecedor", admin)).toEqual([]);
  });

  it("só o que o papel vê", () => {
    expect(searchScreens("cotacoes", railModules({ role: "REQUESTER" }))).toEqual([]);
  });

  it("texto vazio não busca", () => {
    expect(searchScreens("   ", admin)).toEqual([]);
  });
});
