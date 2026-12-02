import { createElement, type ReactNode } from "react";

// Ícones da casca nova com os MESMOS traçados do protótipo aprovado
// (docs/redesign/prototipo/*.dc.html — navVals(), trilho, topo, abas, busca),
// no estilo Lucide: viewBox 24, sem preenchimento, pontas e junções
// arredondadas. Diretriz de 2026-10-23: casca idêntica ao protótipo.
// Tamanho e espessura vêm de quem usa (trilho 20px/1,6; abas 15px/1,8;
// topo 18px/1,7; busca 16px/1,8). Sem JSX de propósito: o cadastro do menu
// (lib/config/supplyModules.ts) importa daqui e roda nos testes em Node.

export type ShellIconProps = { className?: string; size?: number; strokeWidth?: number; "aria-hidden"?: boolean | "true" | "false" };
export type ShellIcon = (props: ShellIconProps) => ReactNode;

type Shape = { d: string } | { circle: [number, number, number] };

function icon(...shapes: Shape[]): ShellIcon {
  return function Icon({ className, size = 20, strokeWidth = 1.6, ...rest }: ShellIconProps) {
    return createElement(
      "svg",
      {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": rest["aria-hidden"] ?? true,
        className,
      },
      ...shapes.map((s, i) =>
        "d" in s ? createElement("path", { key: i, d: s.d }) : createElement("circle", { key: i, cx: s.circle[0], cy: s.circle[1], r: s.circle[2] })
      )
    );
  };
}

// Módulos do Supply (docs/supply-design/telas/Shell.dc.html).
export const AgendaIcon = icon({ d: "M5 4.5h14a2 2 0 012 2V19a2 2 0 01-2 2H5a2 2 0 01-2-2V6.5a2 2 0 012-2zM3 9.5h18M8 3v3M16 3v3" });
export const AssistantIcon = icon({ d: "M21 12a8 8 0 01-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1121 12z" });
export const FactoryIcon = icon({ d: "M3 21V9l6-4v4l6-4v4l6-4v16zM8 21v-4h3v4" });
export const WrenchIcon = icon({ d: "M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.8-3.8a6 6 0 01-7.9 7.9l-6.9 6.9a2.1 2.1 0 01-3-3l6.9-6.9a6 6 0 017.9-7.9z" });
export const AttachIcon = icon({ d: "M21 11.5l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l8.5-8.5a3.7 3.7 0 015.2 5.2l-8.5 8.5a1.8 1.8 0 01-2.6-2.6l7.8-7.8" });
export const SendIcon = icon({ d: "M12 19V5M6 11l6-6 6 6" });
export const PanelToggleIcon = icon({ d: "M5 4h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2zM9 4v16M16 10l-2 2 2 2" });

// Módulos do trilho (navVals do protótipo).
export const HomeIcon = icon({ d: "M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" });
export const CalendarIcon = icon({ d: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4" });
export const InboxIcon = icon({ d: "M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5" });
export const ChartIcon = icon({ d: "M5 20V10M12 20V4M19 20v-7" });
export const UsersIcon = icon({ d: "M5.5 8a3.5 3.5 0 107 0 3.5 3.5 0 00-7 0M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 4.8a3.5 3.5 0 010 6.4M18 14.8c2 .6 3.3 2.3 3.6 4.7" });
export const BriefcaseIcon = icon({ d: "M3 7h18v13H3zM9 7V5a2 2 0 012-2h2a2 2 0 012 2v2" });
export const ClipboardIcon = icon({ d: "M8 3h8v4H8zM6 5H5v16h14V5h-1M9 12h6M9 16h4" });
export const ClockIcon = icon({ d: "M3 12a9 9 0 1018 0 9 9 0 00-18 0M12 7v5l3 2" });
export const TargetIcon = icon({ d: "M3 12a9 9 0 1018 0 9 9 0 00-18 0M8 12a4 4 0 108 0 4 4 0 00-8 0" });
export const MegaphoneIcon = icon({ d: "M4 10v4l12 5V5L4 10zM16 9a3 3 0 010 6" });
export const SparkleIcon = icon({ d: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" });
// Maju (decisão de 2026-10-23): balão de conversa no mesmo traçado — não
// existe no protótipo.
export const ChatIcon = icon({ d: "M4 5h16v11H10l-5 4v-4H4zM8 9.5h8M8 12.5h5" });
// Rodapé do trilho.
export const SettingsIcon = icon({ circle: [12, 12, 3] }, { d: "M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" });
export const HelpIcon = icon({ circle: [12, 12, 9] }, { d: "M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17h.01" });
// "Minha área" (colaborador) não existe no protótipo: a pessoa do ícone de
// Pessoas, sozinha, no mesmo traçado.
export const PersonIcon = icon({ d: "M8.5 8a3.5 3.5 0 107 0 3.5 3.5 0 00-7 0M5.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" });
// Topo, busca e abas.
export const PanelIcon = icon({ d: "M3 5h18v14H3zM9 5v14" });
export const SearchIcon = icon({ circle: [11, 11, 7] }, { d: "M20 20l-4-4" });
export const BellIcon = icon({ d: "M6 16V11a6 6 0 1112 0v5l2 2H4l2-2zM10 21h4" });
export const CloseIcon = icon({ d: "M6 6l12 12M18 6L6 18" });
export const BroomIcon = icon({ d: "M18 3l-7 10M8 11l6 4-4 7-8-5 6-6zM6 16l-2 3M9 18l-2 3M12 15l3-4" });
export const MaximizeIcon = icon({ d: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" });
export const RestoreIcon = icon({ d: "M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" });
// Barra da janela da aba (2026-10-29), como a do navegador/Windows: voltar,
// recarregar, maximizar (um quadrado) e restaurar (dois).
export const ArrowLeftIcon = icon({ d: "M19 12H5M11 6l-6 6 6 6" });
export const ReloadIcon = icon({ d: "M20 11a8 8 0 10-2.3 5.7M20 4v7h-7" });
export const WindowMaximizeIcon = icon({ d: "M5 5h14v14H5z" });
export const WindowRestoreIcon = icon({ d: "M5 9h10v10H5zM9 9V5h10v10h-4" });
export const EnterIcon = icon({ d: "M9 10l-4 4 4 4M5 14h11a3 3 0 003-3V5" });

// Listas (Colaboradores, Fase 3): filtro do estado vazio, botão Exibição,
// seta de ordenação, abrir linha e grupo (Main.dc.html).
export const FunnelIcon = icon({ d: "M4 5h16l-6 7v6l-4 2v-8z" });
export const SlidersIcon = icon({ d: "M4 7h10M18 7h2M4 12h2M10 12h10M4 17h12M20 17h0" }, { circle: [16, 7, 2] }, { circle: [8, 12, 2] }, { circle: [18, 17, 2] });
export const ArrowDownIcon = icon({ d: "M12 5v14M6 13l6 6 6-6" });
export const ChevronRightIcon = icon({ d: "M9 6l6 6-6 6" });
export const ChevronDownIcon = icon({ d: "M6 9l6 6 6-6" });
export const PlusIcon = icon({ d: "M12 5v14M5 12h14" });

// Novidades e Agenda (Fase 5A): Novidades.dc.html e Agenda.dc.html.
export const CalendarPlusIcon = icon({ d: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5" });
export const ChevronLeftIcon = icon({ d: "M15 6l-6 6 6 6" });
export const SparklePlusIcon = icon({ d: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 3v4M17 5h4" });
export const GiftIcon = icon({ d: "M3 9h18v4H3zM5 13v8h14v-8M12 9v12M12 9c-1.5-3-5-4-5-1.5S10 9 12 9zM12 9c1.5-3 5-4 5-1.5S14 9 12 9z" });
export const DocumentIcon = icon({ d: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" });

// Menu superior (variante "top", prototipo-menu-superior/Main.dc.html): balão
// do botão da Maju e a seta do dropdown/"Mais".
export const BubbleIcon = icon({ d: "M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z" });
// Engrenagem do menu superior (prototipo-menu-superior/Main.dc.html).
export const GearIcon = icon({ d: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z" });

// Módulos do Supply (mesmo estilo dos de cima).
export const BoxIcon = icon({ d: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" });
export const CartIcon = icon({ d: "M2 3h3l2.7 12.4a1 1 0 001 .8h8.9a1 1 0 001-.8L20 7H6" }, { circle: [9, 20, 1.4] }, { circle: [18, 20, 1.4] });
export const TruckIcon = icon({ d: "M2 6h11v10H2zM13 9h4l4 4v3h-8" }, { circle: [6.5, 17.5, 1.8] }, { circle: [17.5, 17.5, 1.8] });
