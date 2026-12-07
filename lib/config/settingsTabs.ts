// Abas da Parametrização (/configuracoes?aba=…).
export const PARAM_TABS = [
  { key: "empresa", label: "Dados da empresa", description: "Atualize os dados cadastrais, contatos e endereço da empresa." },
  { key: "usuarios", label: "Usuários e acesso", description: "Convide as pessoas, defina o papel de cada uma e desative quem saiu." },
  { key: "empresas", label: "Empresas do grupo", description: "Empresas que fazem requisições, a sigla da numeração, quem pede, compra, recebe e é Diretoria, e o que fazer quando a compra sai mais cara que o aprovado." },
  { key: "setores", label: "Setores e permissões", description: "Setores e o que cada pessoa pode fazer: criar, ver e aprovar requisições." },
] as const;

export type SettingsTabKey = (typeof PARAM_TABS)[number]["key"];

// Só o administrador mexe na Parametrização.
export function paramTabsFor(role: string): SettingsTabKey[] {
  return role === "ADMIN" ? PARAM_TABS.map((t) => t.key) : [];
}

export function parseSettingsTab(value: string | string[] | undefined, allowed: readonly SettingsTabKey[] = PARAM_TABS.map((t) => t.key)): SettingsTabKey {
  const v = Array.isArray(value) ? value[0] : value;
  if (allowed.includes(v as SettingsTabKey)) return v as SettingsTabKey;
  return allowed[0] ?? "empresa";
}

export function settingsHref(tab: SettingsTabKey, section?: string): string {
  return `/configuracoes?aba=${tab}${section ? `#${section}` : ""}`;
}
