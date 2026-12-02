// Filtros salvos das listas (migration 0071): lista fechada de telas e das
// chaves que cada uma pode guardar. Nunca a busca livre (q) nem a página.
// Puro; testado em tests/unit/listSavedFilters.test.ts.

import { CONDITION_KEY, MAX_CONDITIONS } from "./conditions";

export const MAX_SAVED_PER_SCREEN = 20;
export const MAX_SAVED_NAME = 60;
export const MAX_SAVED_PARAMS = 2000;

const COMMON = ["ordem", CONDITION_KEY];
export const SAVED_FILTER_SCREENS: Record<string, readonly string[]> = {
  fornecedores: ["status", ...COMMON],
  produtos: ["status", ...COMMON],
  requisicoes: ["status", ...COMMON],
  "fila-compras": ["status", ...COMMON],
  recebimento: ["status", ...COMMON],
  colaboradores: ["status", ...COMMON],
  vagas: ["status", "setor", "modelo", ...COMMON],
  "banco-de-talentos": ["situacao", "competencia", "disc", "origem", ...COMMON],
  admissao: ["aba", ...COMMON],
  desligamentos: ["exitType", "reason", ...COMMON],
  atestados: ["status", ...COMMON],
  "meus-atestados": ["status", ...COMMON],
  solicitacoes: ["situacao", ...COMMON],
  avaliacoes: ["tipo", "situacao", ...COMMON],
  "holerites-rh": ["status", "competence", ...COMMON],
  "espelhos-rh": ["status", "competence", ...COMMON],
  "meus-holerites": ["status", "competence", ...COMMON],
  "meus-espelhos": ["status", "competence", ...COMMON],
};

export function isSavedFilterScreen(screen: string): boolean {
  return Object.hasOwn(SAVED_FILTER_SCREENS, screen);
}

// Só as chaves permitidas da tela; cada valor com no máximo 200 caracteres;
// condições limitadas como no endereço. null = tela desconhecida ou grande demais.
export function sanitizeSavedParams(screen: string, raw: string): string | null {
  if (!isSavedFilterScreen(screen)) return null;
  const allowed = SAVED_FILTER_SCREENS[screen];
  const out = new URLSearchParams();
  let conditions = 0;
  for (const [key, value] of new URLSearchParams(raw)) {
    if (!allowed.includes(key) || !value.trim()) continue;
    if (key === CONDITION_KEY) {
      if (conditions >= MAX_CONDITIONS) continue;
      conditions += 1;
      out.append(key, value.slice(0, 200));
    } else if (!out.has(key)) out.set(key, value.slice(0, 200));
  }
  const text = out.toString();
  return text.length <= MAX_SAVED_PARAMS ? text : null;
}

export function normalizeSavedName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, " ");
  return name && name.length <= MAX_SAVED_NAME ? name : null;
}
