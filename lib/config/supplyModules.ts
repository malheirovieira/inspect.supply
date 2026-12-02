import {
  AgendaIcon, AssistantIcon, BoxIcon, CartIcon, ChartIcon, FactoryIcon, HomeIcon, SparkleIcon, TruckIcon, WrenchIcon, type ShellIcon,
} from "@/components/layout/shellIcons";

// Papéis do Supply (Fase 0). Quem aprova cada requisição vem das alçadas
// (Fase 2), não de um papel próprio.
export const ROLES = ["ADMIN", "BUYER", "REQUESTER"] as const;
export type SupplyRole = (typeof ROLES)[number];
export const ROLE_LABELS: Record<SupplyRole, string> = { ADMIN: "Administrador", BUYER: "Comprador", REQUESTER: "Requisitante" };

const EVERYONE = ROLES;
const PURCHASING = ["ADMIN", "BUYER"] as const;

// Quem vê o menu: papel da sessão (lib/session.ts). Não existe licença por
// módulo nesta fase — quando o Supply virar produto, entra aqui.
export type NavigationViewer = { role?: string };

// Módulos da barra (menu superior, abas e busca). Trocar ou acrescentar um
// módulo = uma linha aqui. Uma tela = um link; telas ainda não construídas
// ficam em SOON_FEATURES (lib/config/soonFeatures.ts) e aparecem com o selo
// "Em breve". Montagem em lib/navigation/railNavigation.ts.
export type RailModuleId = "inicio" | "novidades" | "agenda" | "assistente" | "gestao" | "fornecedores" | "compras" | "estoque" | "logistica" | "configuracoes";
// tabLabel: nome da aba quando difere do item do menu ("Lista" abre a aba "Fornecedores").
export type RailLink = { id: string; name: string; href: string; roles: readonly string[]; description?: string; tabLabel?: string };
export type RailModule = {
  id: RailModuleId; name: string; description: string; icon: ShellIcon;
  // Grupos separados por barrinha no menu; "footer" = ponta direita (Parametrização).
  group: 1 | 2 | 3 | "footer"; order: number; roles: readonly string[];
  links?: RailLink[]; settingsTabs?: boolean; startupOnly?: boolean;
  // Sempre dropdown, mesmo com um item só.
  menu?: boolean;
};

export const RAIL_MODULES: readonly RailModule[] = [
  { id: "inicio", name: "Início", description: "Seu ponto de partida no Supply.", icon: HomeIcon, group: 1, order: 10, roles: EVERYONE,
    links: [{ id: "home", name: "Início", href: "/dashboard", roles: EVERYONE }] },
  { id: "novidades", name: "Supply News", description: "Novidades e atualizações do Supply.", icon: SparkleIcon, group: 1, order: 20, roles: EVERYONE, startupOnly: true,
    links: [{ id: "novidades", name: "Supply News", href: "/novidades", roles: EVERYONE }] },
  { id: "agenda", name: "Agenda", description: "Entregas, prazos e compromissos.", icon: AgendaIcon, group: 1, order: 30, roles: EVERYONE,
    links: [{ id: "agenda", name: "Agenda", href: "/agenda", roles: EVERYONE }] },
  { id: "assistente", name: "Assistente IA", description: "Sia, a assistente de IA do Supply.", icon: AssistantIcon, group: 1, order: 40, roles: EVERYONE,
    links: [{ id: "assistente", name: "Assistente IA", href: "/assistente", roles: EVERYONE }] },
  { id: "gestao", name: "Gestão", description: "Indicadores, planejamento, custos e desempenho da cadeia de suprimentos.", icon: ChartIcon, group: 2, order: 50, roles: PURCHASING },
  { id: "fornecedores", name: "Fornecedores", description: "Cadastro e classificação dos fornecedores.", icon: FactoryIcon, group: 2, order: 60, roles: PURCHASING,
    links: [{ id: "fornecedores", name: "Lista", href: "/fornecedores", roles: PURCHASING, tabLabel: "Fornecedores", description: "Cadastro dos fornecedores com CNPJ, contatos e endereço." }] },
  { id: "compras", name: "Compras", description: "Requisições, aprovações, cotações e pedidos de compra.", icon: CartIcon, group: 2, order: 70, roles: EVERYONE,
    links: [
      { id: "requisicoes", name: "Requisições", href: "/compras/requisicoes", roles: EVERYONE, description: "Peça os itens que sua área precisa e acompanhe o andamento." },
      { id: "aprovacoes", name: "Aprovações", href: "/compras/aprovacoes", roles: EVERYONE, description: "Requisições que aguardam a sua aprovação." },
      { id: "fila-compras", name: "Fila de compras", href: "/compras/fila", roles: PURCHASING, description: "Compre as requisições aprovadas e acompanhe a previsão de chegada." },
    ] },
  { id: "estoque", name: "Estoque", description: "Itens, unidades e saldos.", icon: BoxIcon, group: 2, order: 80, roles: PURCHASING,
    links: [{ id: "produtos", name: "Produtos e serviços", href: "/estoque/produtos", roles: PURCHASING, description: "Catálogo do grupo, com as empresas que podem comprar cada produto." }] },
  { id: "logistica", name: "Logística", description: "Entrada de materiais e conferência.", icon: TruckIcon, group: 2, order: 90, roles: PURCHASING, menu: true,
    links: [{ id: "recebimento", name: "Recebimento", href: "/logistica/recebimento", roles: PURCHASING, description: "Registre a entrada dos materiais e confira com o pedido." }] },
  { id: "configuracoes", name: "Parametrização", description: "Dados da empresa e regras do sistema.", icon: WrenchIcon, group: "footer", order: 200, roles: ["ADMIN"], settingsTabs: true },
];
