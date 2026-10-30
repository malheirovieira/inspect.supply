import type { RailNavModule } from "./railNavigation";

// Busca de telas da barra do topo. Puro — testado em tests/unit/searchScreens.test.ts.
// Sem acento e sem diferença de maiúsculas; o nome da tela vale mais que o do
// módulo e que a descrição. Telas "Em breve" entram (abrem a janela de aviso).
export type ScreenResult = { key: string; label: string; module: string; href: string; moduleId: RailNavModule["id"]; soon: boolean };

export const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

export function searchScreens(query: string, modules: RailNavModule[], limit = 6): ScreenResult[] {
  const q = normalize(query);
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored = modules.flatMap((m) =>
    m.links.map((link) => {
      const name = normalize(link.name);
      const haystack = `${name} ${normalize(m.name)} ${normalize(link.description ?? "")}`;
      if (!words.every((w) => haystack.includes(w))) return null;
      const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : 2;
      return { score, result: { key: `${m.id}:${link.id}`, label: link.name, module: m.name, href: link.href, moduleId: m.id, soon: Boolean(link.soon) } };
    })
  ).filter((x): x is { score: number; result: ScreenResult } => x !== null);
  // Mesma tela em dois lugares: uma vez só.
  const seen = new Set<string>();
  return scored
    .sort((a, b) => a.score - b.score || Number(a.result.soon) - Number(b.result.soon) || a.result.label.localeCompare(b.result.label, "pt-BR"))
    .map((s) => s.result)
    .filter((r) => (seen.has(r.href) ? false : (seen.add(r.href), true)))
    .slice(0, limit);
}
