// Listas padronizadas da casca nova (pedido de 2026-10-27): toda lista abre
// SEM dados, com "Exibir: Selecione"; os registros só aparecem depois de
// escolher uma opção (ou pesquisar). "Todos" vira um valor explícito no
// endereço (?<chave>=todos), porque o vazio passou a ser "Selecione". Puro;
// testado em tests/unit/listGate.test.ts.

export const ALL_VALUE = "todos";

// Valor do filtro para a consulta: "todos" = sem filtro (o padrão da tela).
export function gateValue(raw: string | null | undefined): string | undefined {
  if (!raw || raw === ALL_VALUE) return undefined;
  return raw;
}

// Lista fechada ("Selecione"): só com a casca nova, sem opção escolhida e
// sem busca nem outro filtro preenchido.
export function isGated(shell: boolean, display: string | null | undefined, others: (string | null | undefined)[] = []): boolean {
  return shell && !display && others.every((v) => !v || !v.trim());
}

// Endereço de um atalho do estado inicial: o caminho com o filtro escolhido.
export function gateHref(path: string, key: string, value: string): string {
  return `${path}?${new URLSearchParams({ [key]: value || ALL_VALUE }).toString()}`;
}
