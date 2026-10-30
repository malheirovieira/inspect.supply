// Abas de telas abertas da casca nova (redesignShell — Fase 2 do redesenho,
// docs/redesign/02-especificacao-e-roadmap.md, seções 1.1 e 5.6). Puro —
// testado em tests/unit/openTabs.test.ts; estado e navegação em
// components/layout/OpenTabs.tsx.
//
// Regras: uma aba = uma TELA do menu (tabForRoute); abrir uma tela que já
// tem aba ativa essa aba (e atualiza a rota dela); sem aba, cria uma à
// direita da ativa. Home e rotas fora do menu não criam aba (nenhuma fica
// ativa). O workspace persistente passa Infinity para não descartar
// processos em andamento; o limite padrão fica disponível para outros usos.
// Fechar a ativa vai para a vizinha (anterior; senão, a seguinte);
// fechar a última ou "Fechar todas" vai para /dashboard.
//
// Storage (sessionStorage): SÓ { id, route, label, icon, scrollTop,
// openedAt }. A rota guarda o pathname e parâmetros de uma LISTA FECHADA com
// valores curtos (enumerações, ids, datas) — nada de texto livre (q, busca,
// nomes, CPF). O rótulo é sempre o nome da tela.

export type OpenTab = {
  id: string; // id da tela (submenu do trilho; "configuracoes" para Configurações)
  route: string; // pathname + parâmetros permitidos
  label: string; // nome da tela
  icon: string; // id do módulo do trilho (o ícone sai do cadastro na hora de desenhar)
  scrollTop: number;
  openedAt: number;
};
export type TabsState = { tabs: OpenTab[]; activeId: string | null };
export type TabTarget = { id: string; label: string; icon: string };

export const TAB_LIMIT = 8;
export const HOME_ROUTE = "/dashboard";
export const EMPTY_TABS: TabsState = { tabs: [], activeId: null };

// Parâmetros de URL das telas que são enumerações, ids ou datas (filtros,
// aba interna, ordenação, página, vista, agrupamento). Qualquer outro — q, busca, texto
// digitado — é descartado.
export const ALLOWED_ROUTE_PARAMS: readonly string[] = [
  "aba", "tab", "status", "situacao", "tipo", "origem", "modelo", "role", "ordem", "pagina",
  "view", "vista", "periodo", "competencia", "competence", "m", "data", "reason", "exitType",
  "disc", "area", "vaga", "candidatura", "novo", "nova", "salvo", "agrupar",
];
// Valor curto sem espaço (enumeração, uuid, data, número). Texto com espaço,
// acento ou longo fica de fora mesmo numa chave permitida.
const SAFE_VALUE = /^[A-Za-z0-9_.:-]{1,64}$/;
const SAFE_HASH = /^#[a-z0-9-]{1,40}$/;

export function sanitizeRoute(route: string): string {
  const hashIndex = route.indexOf("#");
  const hash = hashIndex > -1 ? route.slice(hashIndex) : "";
  const withoutHash = hashIndex > -1 ? route.slice(0, hashIndex) : route;
  const [rawPath, rawQuery = ""] = withoutHash.split("?", 2);
  const path = rawPath.startsWith("/") ? rawPath.replace(/\/+$/, "") || "/" : "/";
  const params = new URLSearchParams(rawQuery);
  const kept = new URLSearchParams();
  for (const key of ALLOWED_ROUTE_PARAMS) {
    const value = params.get(key);
    if (value !== null && SAFE_VALUE.test(value)) kept.set(key, value);
  }
  const query = kept.toString();
  return `${path}${query ? `?${query}` : ""}${SAFE_HASH.test(hash) ? hash : ""}`;
}

// Navegação aconteceu (qualquer origem: trilho, painel, busca, link,
// Voltar/Avançar). target null = Home ou rota fora do menu.
export function visitRoute(state: TabsState, target: TabTarget | null, route: string, now: number, limit = TAB_LIMIT): TabsState {
  if (!target) return state.activeId === null ? state : { ...state, activeId: null };
  const clean = sanitizeRoute(route);
  const existing = state.tabs.find((t) => t.id === target.id);
  if (existing) {
    return {
      tabs: state.tabs.map((t) => (t.id === target.id ? { ...t, route: clean, label: target.label, icon: target.icon } : t)),
      activeId: target.id,
    };
  }
  let tabs = state.tabs;
  if (tabs.length >= limit) {
    const candidates = tabs.filter((t) => t.id !== state.activeId);
    const oldest = candidates.reduce<OpenTab | null>((a, t) => (!a || t.openedAt < a.openedAt ? t : a), null);
    if (oldest) tabs = tabs.filter((t) => t.id !== oldest.id);
  }
  const tab: OpenTab = { id: target.id, route: clean, label: target.label, icon: target.icon, scrollTop: 0, openedAt: now };
  const activeIndex = tabs.findIndex((t) => t.id === state.activeId);
  const at = activeIndex > -1 ? activeIndex + 1 : tabs.length;
  return { tabs: [...tabs.slice(0, at), tab, ...tabs.slice(at)], activeId: tab.id };
}

// navigateTo null = fechou uma aba NÃO ativa: nada de navegar.
export function closeTab(state: TabsState, id: string): { state: TabsState; navigateTo: string | null } {
  const index = state.tabs.findIndex((t) => t.id === id);
  if (index === -1) return { state, navigateTo: null };
  const tabs = state.tabs.filter((t) => t.id !== id);
  if (state.activeId !== id) return { state: { ...state, tabs }, navigateTo: null };
  const neighbor = state.tabs[index - 1] ?? state.tabs[index + 1] ?? null;
  return { state: { tabs, activeId: neighbor?.id ?? null }, navigateTo: neighbor ? neighbor.route : HOME_ROUTE };
}

export function closeAllTabs(): { state: TabsState; navigateTo: string } {
  return { state: EMPTY_TABS, navigateTo: HOME_ROUTE };
}

// Reordenar (arrastar a aba ou Ctrl+Shift+setas): leva a aba para a posição
// `toIndex` (limitada à faixa). Não muda a ativa nem navega.
export function moveTab(state: TabsState, id: string, toIndex: number): TabsState {
  const from = state.tabs.findIndex((t) => t.id === id);
  if (from === -1) return state;
  const to = Math.max(0, Math.min(state.tabs.length - 1, toIndex));
  if (from === to) return state;
  const tabs = [...state.tabs];
  const [tab] = tabs.splice(from, 1);
  tabs.splice(to, 0, tab);
  return { ...state, tabs };
}

export function setTabScroll(state: TabsState, id: string, scrollTop: number): TabsState {
  const top = Math.max(0, Math.round(scrollTop));
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab || tab.scrollTop === top) return state;
  return { ...state, tabs: state.tabs.map((t) => (t.id === id ? { ...t, scrollTop: top } : t)) };
}

export function serializeTabs(state: TabsState): string {
  return JSON.stringify({
    v: 1,
    activeId: state.activeId,
    tabs: state.tabs.map(({ id, route, label, icon, scrollTop, openedAt }) => ({ id, route: sanitizeRoute(route), label, icon, scrollTop, openedAt })),
  });
}

// Restaura do sessionStorage validando CADA aba com o menu do usuário ATUAL
// (resolve = tabForRoute): aba cuja rota não é mais uma tela dele (perfil ou
// licença mudou) ou que mudou de identidade é descartada. Rótulo e ícone
// vêm do cadastro, não do que estava guardado. Dado corrompido ou de outra
// versão = sem abas.
export function restoreTabs(raw: string | null, resolve: (route: string) => TabTarget | null, limit = TAB_LIMIT): TabsState {
  if (!raw) return EMPTY_TABS;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return EMPTY_TABS;
  }
  if (!data || typeof data !== "object" || (data as { v?: unknown }).v !== 1 || !Array.isArray((data as { tabs?: unknown }).tabs)) return EMPTY_TABS;
  const seen = new Set<string>();
  const tabs: OpenTab[] = [];
  for (const item of (data as { tabs: unknown[] }).tabs) {
    if (!item || typeof item !== "object") continue;
    const { id, route, scrollTop, openedAt } = item as Record<string, unknown>;
    if (typeof id !== "string" || typeof route !== "string") continue;
    const clean = sanitizeRoute(route);
    const target = resolve(clean);
    if (!target || target.id !== id || seen.has(id)) continue;
    seen.add(id);
    tabs.push({
      id,
      route: clean,
      label: target.label,
      icon: target.icon,
      scrollTop: typeof scrollTop === "number" && Number.isFinite(scrollTop) ? Math.max(0, Math.round(scrollTop)) : 0,
      openedAt: typeof openedAt === "number" && Number.isFinite(openedAt) ? openedAt : 0,
    });
    if (tabs.length >= limit) break;
  }
  const activeId = (data as { activeId?: unknown }).activeId;
  return { tabs, activeId: typeof activeId === "string" && tabs.some((t) => t.id === activeId) ? activeId : null };
}

export const tabsStorageKey = (companyId: string, userId: string) => `supply:open-tabs:v1:${companyId}:${userId}`;
export const TABS_STORAGE_PREFIX = "supply:open-tabs:";
