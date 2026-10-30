import { RAIL_MODULES, type RailModule } from "@/lib/config/supplyModules";
import { railModules } from "@/lib/navigation/railNavigation";

// Menu de teste: o cadastro real com telas de exemplo nos módulos que ainda
// só têm "Em breve" — para testar abas, rotas e janelas sem depender das
// fases futuras. Produtos/Fornecedores e Cotações/Pedidos só para compras.
export const TEST_REGISTRY: RailModule[] = RAIL_MODULES.map((m) =>
  m.id === "cadastros"
    ? { ...m, links: [{ id: "produtos", name: "Produtos", href: "/produtos", roles: m.roles }, { id: "fornecedores", name: "Fornecedores", href: "/fornecedores", roles: m.roles }] }
    : m.id === "compras"
      ? { ...m, links: [{ id: "pedidos", name: "Pedidos de compra", href: "/compras/pedidos", roles: m.roles }, { id: "cotacoes", name: "Cotações", href: "/compras/cotacoes", roles: m.roles }] }
      : m
);

export const testMenu = (role: string) => railModules({ role }, TEST_REGISTRY);
