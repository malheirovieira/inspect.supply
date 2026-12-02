import { RAIL_MODULES, type NavigationViewer, type RailModule, type RailModuleId } from "@/lib/config/supplyModules";
import { PARAM_TABS, paramTabsFor, settingsHref } from "@/lib/config/settingsTabs";
import { SOON_FEATURES, soonHref } from "@/lib/config/soonFeatures";

// Montagem do menu (barra de módulos, abas e busca). Puro — testado em
// tests/unit/railNavigation.test.ts. O papel filtra o que aparece; a
// autorização de verdade continua no servidor (lib/session.ts).

// soon: tela planejada, ainda não construída ("Em breve" — abre a janela "Em
// desenvolvimento"); description: texto do menu.
export type RailNavLink = { id: string; name: string; href: string; soon?: true; quiet?: true; description?: string; tabLabel?: string };
export type RailNavModule = Pick<RailModule, "id" | "name" | "description" | "icon" | "group" | "startupOnly" | "menu"> & { links: RailNavLink[] };

const allowed = (roles: readonly string[], viewer: NavigationViewer) => Boolean(viewer.role && roles.includes(viewer.role));

function linksFor(module: RailModule, viewer: NavigationViewer): RailNavLink[] {
  const tabs: RailNavLink[] = module.settingsTabs
    ? PARAM_TABS.filter((tab) => paramTabsFor(viewer.role ?? "").includes(tab.key)).map((tab) => ({ id: `configuracoes-${tab.key}`, name: tab.label, href: settingsHref(tab.key), description: tab.description }))
    : [];
  const own: RailNavLink[] = (module.links ?? [])
    .filter((l) => allowed(l.roles, viewer))
    .map(({ id, name, href, description, tabLabel }) => ({ id, name, href, ...(description ? { description } : {}), ...(tabLabel ? { tabLabel } : {}) }));
  // Planejadas ("Em breve") depois das prontas, na ordem do cadastro.
  const soon = SOON_FEATURES.filter((f) => f.rail === module.id && allowed(f.roles, viewer)).map(
    (f): RailNavLink => ({ id: `em-breve-${f.slug}`, name: f.name, href: soonHref(f.slug), soon: true, ...(f.quiet ? { quiet: true } : {}), description: f.description })
  );
  return [...tabs, ...own, ...soon];
}

export function railModules(viewer: NavigationViewer, registry: readonly RailModule[] = RAIL_MODULES): RailNavModule[] {
  return registry
    .filter((m) => allowed(m.roles, viewer))
    .sort((a, b) => a.order - b.order)
    .map((m) => ({ id: m.id, name: m.name, description: m.description, icon: m.icon, group: m.group, ...(m.startupOnly ? { startupOnly: true } : {}), ...(m.menu ? { menu: true } : {}), links: linksFor(m, viewer) }))
    .filter((m) => m.links.length > 0);
}

const pathOf = (href: string) => href.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
const queryOf = (href: string) => new URLSearchParams(href.split("?")[1]?.split("#")[0] ?? "");

// Tela ativa: a rota mais específica vence entre TODOS os módulos. Várias
// telas na mesma rota (abas da Parametrização): vence a que bate com a query;
// sem query, a primeira. Início só acende em /dashboard exato.
export function activeRailLink(pathname: string, search: string, modules: RailNavModule[]): { moduleId: RailModuleId; linkId: string } | null {
  const path = pathOf(pathname);
  const params = new URLSearchParams(search);
  const candidates = modules.flatMap((m) => m.links.map((link) => ({ m, link, base: pathOf(link.href) })))
    .filter(({ base }) => (base === "/dashboard" ? path === base : path === base || path.startsWith(`${base}/`)));
  if (candidates.length === 0) return null;
  const longest = Math.max(...candidates.map((c) => c.base.length));
  const best = candidates.filter((c) => c.base.length === longest);
  const byQuery = best.find(({ link }) => [...queryOf(link.href)].every(([k, v]) => params.get(k) === v)) ?? best[0];
  return { moduleId: byQuery.m.id, linkId: byQuery.link.id };
}

// Tela (aba) de uma rota. Uma aba = uma tela do menu; rotas de detalhe
// pertencem à tela de prefixo mais específico. Parametrização é UMA aba só.
// Home (/dashboard) e rotas fora do menu: null (não criam aba).
export function tabForRoute(route: string, modules: RailNavModule[]): { id: string; label: string; icon: RailModuleId } | null {
  const [beforeHash] = route.split("#", 1);
  const [pathname, search = ""] = beforeHash.split("?", 2);
  const active = activeRailLink(pathname, search, modules);
  if (!active) return null;
  const navModule = modules.find((m) => m.id === active.moduleId)!;
  if (navModule.links.find((l) => l.id === active.linkId)?.href === "/dashboard") return null;
  if (navModule.id === "configuracoes") return { id: "configuracoes", label: navModule.name, icon: navModule.id };
  const link = navModule.links.find((l) => l.id === active.linkId)!;
  return { id: link.id, label: link.tabLabel ?? link.name, icon: navModule.id };
}

// Dica da aba ("Módulo › Tela"); módulo de uma tela só com o mesmo nome: só ele.
export function tabPath(tab: { label: string; icon: string }, modules: RailNavModule[]): string {
  const navModule = modules.find((m) => m.id === tab.icon);
  return !navModule || navModule.name === tab.label ? tab.label : `${navModule.name} › ${tab.label}`;
}
