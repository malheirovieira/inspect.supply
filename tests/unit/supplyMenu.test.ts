import { describe, expect, it } from "vitest";
import { railModules, activeRailLink } from "@/lib/navigation/railNavigation";
import { topNavModel } from "@/lib/navigation/topNavigation";
import { searchScreens } from "@/lib/navigation/searchScreens";
import { SOON_FEATURES, findSoonFeature, soonHref } from "@/lib/config/soonFeatures";
import { RAIL_MODULES, ROLES } from "@/lib/config/supplyModules";

const ids = (role: string) => railModules({ role }).map((m) => m.id);

describe("menu do Supply por papel", () => {
  it("administrador vê todos os módulos, com a Parametrização no fim", () => {
    expect(ids("ADMIN")).toEqual(["inicio", "novidades", "cadastros", "requisicoes", "compras", "recebimento", "indicadores", "configuracoes"]);
  });

  it("comprador não vê a Parametrização", () => {
    expect(ids("BUYER")).toEqual(["inicio", "novidades", "cadastros", "requisicoes", "compras", "recebimento", "indicadores"]);
  });

  it("requisitante vê só Início, Supply News e Requisições", () => {
    expect(ids("REQUESTER")).toEqual(["inicio", "novidades", "requisicoes"]);
    const requisicoes = railModules({ role: "REQUESTER" }).find((m) => m.id === "requisicoes")!;
    expect(requisicoes.links.map((l) => l.name)).toEqual(["Requisições", "Aprovações"]);
  });

  it("sem papel conhecido, nenhum módulo", () => {
    expect(ids("")).toEqual([]);
    expect(ids("HR")).toEqual([]);
  });

  it("telas planejadas aparecem como \"Em breve\" e abrem /em-breve/<slug>", () => {
    const cadastros = railModules({ role: "ADMIN" }).find((m) => m.id === "cadastros")!;
    expect(cadastros.links.every((l) => l.soon)).toBe(true);
    expect(cadastros.links.map((l) => l.href)).toContain(soonHref("fornecedores"));
    expect(findSoonFeature("fornecedores")?.name).toBe("Fornecedores");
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

  it("Parametrização acende pela rota da aba", () => {
    expect(activeRailLink("/configuracoes", "aba=empresa", railModules({ role: "ADMIN" }))).toEqual({ moduleId: "configuracoes", linkId: "configuracoes-empresa" });
  });
});

describe("barra de módulos", () => {
  it("Início fixo à esquerda; Supply News fora do menu; Parametrização por último", () => {
    const model = topNavModel(railModules({ role: "ADMIN" }));
    expect(model.fixed.map((e) => e.module.id)).toEqual(["inicio"]);
    expect(model.scrolling.map((e) => e.module.id)).toEqual(["cadastros", "requisicoes", "compras", "recebimento", "indicadores", "configuracoes"]);
    expect(model.fixed[0]).toMatchObject({ kind: "link", href: "/dashboard" });
  });
});

describe("busca de telas", () => {
  const admin = railModules({ role: "ADMIN" });

  it("acha sem acento e sem diferença de maiúsculas", () => {
    expect(searchScreens("COTACAO", admin).map((r) => r.label)).toEqual(["Cotações"]);
    expect(searchScreens("fornec", admin)[0]).toMatchObject({ label: "Fornecedores", module: "Cadastros", soon: true });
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
    expect(searchScreens("fornecedores", railModules({ role: "REQUESTER" }))).toEqual([]);
  });

  it("texto vazio não busca", () => {
    expect(searchScreens("   ", admin)).toEqual([]);
  });
});
