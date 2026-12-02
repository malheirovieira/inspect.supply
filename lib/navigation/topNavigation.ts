import type { RailNavModule } from "./railNavigation";

// Barra de módulos (menu superior). Puro — testado em
// tests/unit/topNavigation.test.ts. Os módulos e as telas vêm de
// railModules (papel, telas reais e "Em breve"). Aqui só a forma de mostrar:
//   - módulo com 1 item = link direto, sem seta;
//   - módulo com 2+ itens (ou marcado `menu`) = botão que abre o dropdown;
//   - Parametrização (rodapé do trilho) = módulo no fim da barra, separado;
//   - Supply News permanece no mapa de rotas, sem atalho de menu.

export type TopNavEntry =
  | { kind: "link"; module: RailNavModule; href: string }
  | { kind: "menu"; module: RailNavModule };

export type TopNavModel = {
  // Atalhos fixos à esquerda e módulos com rolagem, seguidos da Parametrização.
  fixed: TopNavEntry[];
  scrolling: TopNavEntry[];
};

export function toEntry(module: RailNavModule): TopNavEntry {
  return module.links.length === 1 && !module.menu ? { kind: "link", module, href: module.links[0].href } : { kind: "menu", module };
}

export function topNavModel(modules: readonly RailNavModule[]): TopNavModel {
  const entries = modules.filter((m) => !m.startupOnly && m.group !== "footer" && m.links.length > 0).map(toEntry);
  const settings = modules.find((m) => m.id === "configuracoes" && m.links.length > 0) ?? null;
  if (settings) entries.push(toEntry(settings));
  return {
    fixed: entries.filter((entry) => entry.module.group === 1),
    scrolling: entries.filter((entry) => entry.module.group !== 1),
  };
}

// Separa a Parametrização das outras ferramentas da faixa rolável.
export function startsTopNavGroup(entries: readonly TopNavEntry[], index: number): boolean {
  const previous = entries[index - 1]?.module;
  const current = entries[index]?.module;
  if (!previous || !current) return false;
  return previous.group !== "footer" && current.group === "footer";
}

// Mouse vertical e trackpad horizontal movem a mesma faixa. deltaMode:
// 0 = pixels, 1 = linhas, 2 = páginas. Não soma os dois eixos de um gesto.
export function navWheelDelta(deltaX: number, deltaY: number, deltaMode: number, pageWidth: number): number {
  const delta = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
  return delta * (deltaMode === 1 ? 16 : deltaMode === 2 ? pageWidth : 1);
}

// Setas dentro do dropdown (padrão disclosure): ↓/↑ andam em volta, Home/End
// vão às pontas. Outras teclas: null (o navegador cuida).
export function menuKeyStep(index: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  if (key === "ArrowDown") return index < 0 ? 0 : (index + 1) % count;
  if (key === "ArrowUp") return index < 0 ? count - 1 : (index - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

// ←/→ entre os botões da barra (mesma regra, sem Home/End).
export function barKeyStep(index: number, count: number, key: string): number | null {
  if (count <= 0) return null;
  if (key === "ArrowRight") return (index + 1) % count;
  if (key === "ArrowLeft") return (index - 1 + count) % count;
  return null;
}

// Iniciais da empresa para o placeholder da logo (sem logo cadastrada).
export function companyInitials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0] ?? "";
  const last = words.length > 1 ? words[words.length - 1][0] ?? "" : words[0][1] ?? "";
  return (first + last).toUpperCase();
}
