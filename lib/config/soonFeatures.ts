import type { RailModuleId } from "@/lib/config/supplyModules";

// Telas planejadas que ainda não existem. Aparecem no menu com o selo "Em
// breve"; clicar abre a janela "Em desenvolvimento" (rota /em-breve/<slug>,
// interceptada em @modal). Quando a tela for construída, sai daqui e entra
// nos links do módulo em lib/config/supplyModules.ts.
// quiet: sem o selo no menu (o design mostra a tela como pronta), mas ainda
// abre "Em desenvolvimento".
export type SoonFeature = { slug: string; name: string; description: string; rail: RailModuleId; roles: readonly string[]; quiet?: true };

const PURCHASING = ["ADMIN", "BUYER"] as const;

export const SOON_FEATURES: readonly SoonFeature[] = [
  // Gestão (textos do design: placeholders)
  { slug: "indicadores", name: "Indicadores", description: "Acompanhe ruptura, giro de estoque e nível de serviço.", rail: "gestao", roles: PURCHASING, quiet: true },
  { slug: "desempenho-fornecedores", name: "Desempenho de fornecedores", description: "Avalie prazo, qualidade e custo de cada fornecedor.", rail: "gestao", roles: PURCHASING, quiet: true },
  { slug: "previsao-demanda", name: "Previsão de demanda", description: "Projete o consumo por item e por período.", rail: "gestao", roles: PURCHASING },
  { slug: "planejamento-suprimentos", name: "Planejamento de suprimentos", description: "Planeje compras e reposição por categoria.", rail: "gestao", roles: PURCHASING },
  { slug: "projecao-custos", name: "Projeção de custos", description: "Projete o custo de compras e de frete ao longo do ano.", rail: "gestao", roles: PURCHASING },
  { slug: "contratos-precos", name: "Contratos e preços", description: "Preços negociados e vigência dos contratos.", rail: "gestao", roles: PURCHASING },
  { slug: "classificacao-abc-xyz", name: "Classificação ABC/XYZ", description: "Classifique itens por valor e variabilidade de consumo.", rail: "gestao", roles: PURCHASING },
  { slug: "plano-contingencia", name: "Plano de contingência", description: "Fornecedores alternativos para os itens críticos.", rail: "gestao", roles: PURCHASING },
  { slug: "melhoria-continua", name: "Melhoria contínua", description: "Planos de ação para metas de custo e nível de serviço.", rail: "gestao", roles: PURCHASING },
  // Fornecedores
  { slug: "categorias", name: "Categorias", description: "Agrupe fornecedores e produtos para filtrar e analisar os gastos.", rail: "fornecedores", roles: PURCHASING },
  // Compras
  { slug: "cotacoes", name: "Cotações", description: "Peça preços a vários fornecedores e compare no mapa de cotação.", rail: "compras", roles: PURCHASING },
  { slug: "pedidos", name: "Pedidos de compra", description: "Emita, aprove e envie os pedidos aos fornecedores.", rail: "compras", roles: PURCHASING },
  // Estoque
  { slug: "unidades", name: "Unidades de medida", description: "Unidade, caixa, quilo, metro e as demais unidades de compra.", rail: "estoque", roles: PURCHASING },
  { slug: "estoque", name: "Saldos de estoque", description: "Saldos, movimentações e ponto de reposição.", rail: "estoque", roles: PURCHASING },
  // Logística
  // Parametrização
  { slug: "centros-de-custo", name: "Centros de custo", description: "Áreas que recebem as despesas das compras.", rail: "configuracoes", roles: ["ADMIN"] },
];

export const soonHref = (slug: string) => `/em-breve/${slug}`;
export const findSoonFeature = (slug: string) => SOON_FEATURES.find((f) => f.slug === slug) ?? null;
