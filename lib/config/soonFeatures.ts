import type { RailModuleId } from "@/lib/config/supplyModules";

// Telas planejadas que ainda não existem. Aparecem no menu com o selo "Em
// breve"; clicar abre a janela "Em desenvolvimento" (rota /em-breve/<slug>,
// interceptada em @modal). Quando a tela for construída, sai daqui e entra
// nos links do módulo em lib/config/supplyModules.ts.
export type SoonFeature = { slug: string; name: string; description: string; rail: RailModuleId; roles: readonly string[] };

const PURCHASING = ["ADMIN", "BUYER"] as const;
const EVERYONE = ["ADMIN", "BUYER", "REQUESTER"] as const;

export const SOON_FEATURES: readonly SoonFeature[] = [
  // Fase 1 — Cadastros
  { slug: "produtos", name: "Produtos e serviços", description: "Itens que a empresa compra, com unidade, categoria e código.", rail: "cadastros", roles: PURCHASING },
  { slug: "categorias", name: "Categorias", description: "Agrupe os produtos para filtrar e analisar os gastos.", rail: "cadastros", roles: PURCHASING },
  { slug: "unidades", name: "Unidades de medida", description: "Unidade, caixa, quilo, metro e as demais unidades de compra.", rail: "cadastros", roles: PURCHASING },
  { slug: "fornecedores", name: "Fornecedores", description: "Cadastro dos fornecedores com CNPJ, contatos e endereço.", rail: "cadastros", roles: PURCHASING },
  { slug: "centros-de-custo", name: "Centros de custo", description: "Áreas que recebem as despesas das compras.", rail: "cadastros", roles: PURCHASING },
  { slug: "usuarios", name: "Usuários e acesso", description: "Convide as pessoas e defina o papel de cada uma.", rail: "configuracoes", roles: ["ADMIN"] },
  // Fase 2 — Requisições
  { slug: "requisicoes", name: "Requisições", description: "Peça os itens que sua área precisa e acompanhe o andamento.", rail: "requisicoes", roles: EVERYONE },
  { slug: "aprovacoes", name: "Aprovações", description: "Requisições que aguardam a sua aprovação.", rail: "requisicoes", roles: EVERYONE },
  { slug: "alcadas", name: "Alçadas de aprovação", description: "Quem aprova cada requisição, por valor e centro de custo.", rail: "configuracoes", roles: ["ADMIN"] },
  // Fase 3 — Cotação
  { slug: "cotacoes", name: "Cotações", description: "Peça preços a vários fornecedores e compare no mapa de cotação.", rail: "compras", roles: PURCHASING },
  // Fase 4 — Pedido de compra
  { slug: "pedidos", name: "Pedidos de compra", description: "Emita, aprove e envie os pedidos aos fornecedores.", rail: "compras", roles: PURCHASING },
  // Depois
  { slug: "recebimento", name: "Recebimento", description: "Registre a entrada dos materiais e confira com o pedido.", rail: "recebimento", roles: PURCHASING },
  { slug: "estoque", name: "Estoque", description: "Saldos, movimentações e ponto de reposição.", rail: "recebimento", roles: PURCHASING },
  { slug: "contratos", name: "Contratos", description: "Contratos com fornecedores, vigência e reajustes.", rail: "compras", roles: PURCHASING },
  { slug: "indicadores", name: "Indicadores de compras", description: "Gastos por área, prazos de entrega e economia nas cotações.", rail: "indicadores", roles: PURCHASING },
];

export const soonHref = (slug: string) => `/em-breve/${slug}`;
export const findSoonFeature = (slug: string) => SOON_FEATURES.find((f) => f.slug === slug) ?? null;
