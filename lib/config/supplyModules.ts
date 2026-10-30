import {
  BoxIcon, CartIcon, ChartIcon, ClipboardIcon, GearIcon, HomeIcon, SparkleIcon, TruckIcon, type ShellIcon,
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

// Módulos da barra (menu superior, abas e busca). Uma tela = um link; telas
// ainda não construídas ficam em SOON_FEATURES (lib/config/soonFeatures.ts)
// e aparecem com o selo "Em breve". Montagem em lib/navigation/railNavigation.ts.
export type RailModuleId = "inicio" | "novidades" | "cadastros" | "requisicoes" | "compras" | "recebimento" | "indicadores" | "configuracoes";
export type RailLink = { id: string; name: string; href: string; roles: readonly string[]; description?: string };
export type RailModule = {
  id: RailModuleId; name: string; description: string; icon: ShellIcon;
  // Grupos separados por barrinha no menu; "footer" = ponta direita (Parametrização).
  group: 1 | 2 | 3 | "footer"; order: number; roles: readonly string[];
  links?: RailLink[]; settingsTabs?: boolean; startupOnly?: boolean;
};

export const RAIL_MODULES: readonly RailModule[] = [
  { id: "inicio", name: "Início", description: "Seu ponto de partida no Supply.", icon: HomeIcon, group: 1, order: 10, roles: EVERYONE,
    links: [{ id: "home", name: "Início", href: "/dashboard", roles: EVERYONE }] },
  { id: "novidades", name: "Supply News", description: "Novidades e atualizações do Supply.", icon: SparkleIcon, group: 1, order: 20, roles: EVERYONE, startupOnly: true,
    links: [{ id: "novidades", name: "Supply News", href: "/novidades", roles: EVERYONE }] },
  { id: "cadastros", name: "Cadastros", description: "Produtos, fornecedores, unidades e centros de custo.", icon: BoxIcon, group: 2, order: 30, roles: PURCHASING },
  { id: "requisicoes", name: "Requisições", description: "Pedidos internos de compra e aprovações.", icon: ClipboardIcon, group: 2, order: 40, roles: EVERYONE },
  { id: "compras", name: "Compras", description: "Cotações e pedidos de compra.", icon: CartIcon, group: 2, order: 50, roles: PURCHASING },
  { id: "recebimento", name: "Recebimento", description: "Entrada de materiais e conferência.", icon: TruckIcon, group: 3, order: 60, roles: PURCHASING },
  { id: "indicadores", name: "Indicadores", description: "Gastos, prazos e desempenho de fornecedores.", icon: ChartIcon, group: 3, order: 70, roles: PURCHASING },
  { id: "configuracoes", name: "Parametrização", description: "Dados da empresa e regras do sistema.", icon: GearIcon, group: "footer", order: 200, roles: ["ADMIN"], settingsTabs: true },
];
