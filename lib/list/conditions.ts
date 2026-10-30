// Filtro personalizado das listas da casca nova (modal do funil, pedido de
// 2026-10-28): várias condições Campo · Condição · Valor, todas valendo
// juntas (E). No endereço: ?f=<campo>~<op>~<valor> repetido. Puro; testado
// em tests/unit/listConditions.test.ts.

import { fold } from "./localFilter";

export const CONDITION_KEY = "f";
export const MAX_CONDITIONS = 5;
export const MAX_CONDITION_VALUE = 100;

export type ConditionOp = "contem" | "igual" | "comeca" | "nao_contem" | "vazio" | "nao_vazio";
export const CONDITION_OPS: readonly { value: ConditionOp; label: string; needsValue: boolean }[] = [
  { value: "contem", label: "contém", needsValue: true },
  { value: "igual", label: "é igual a", needsValue: true },
  { value: "comeca", label: "começa com", needsValue: true },
  { value: "nao_contem", label: "não contém", needsValue: true },
  { value: "vazio", label: "está vazio", needsValue: false },
  { value: "nao_vazio", label: "não está vazio", needsValue: false },
];
export type Condition = { field: string; op: ConditionOp; value: string };
// Campo do catálogo de uma tela; `options` = valores fixos (select no modal).
export type ConditionField = { value: string; label: string; options?: { value: string; label: string }[] };

type ParamSource = { getAll(key: string): string[]; get(key: string): string | null };

export const needsValue = (op: ConditionOp) => CONDITION_OPS.find((o) => o.value === op)!.needsValue;
const isOp = (op: string): op is ConditionOp => CONDITION_OPS.some((o) => o.value === op);

// "~" e "%" no valor viram %7E / %25 (o resto vai como está; a URL codifica).
const escape = (v: string) => v.replace(/%/g, "%25").replace(/~/g, "%7E");
const unescape = (v: string) => v.replace(/%7E/gi, "~").replace(/%25/g, "%");

export function serializeCondition(c: Condition): string {
  return `${c.field}~${c.op}~${needsValue(c.op) ? escape(c.value.slice(0, MAX_CONDITION_VALUE)) : ""}`;
}

// Condição completa (campo e, se o operador pede, valor)?
export function isComplete(c: Condition): boolean {
  return Boolean(c.field) && (!needsValue(c.op) || c.value.trim() !== "");
}

// Lê as condições válidas do endereço. Campo fora do catálogo, operador
// desconhecido ou valor vazio quando obrigatório = ignorado. O par antigo
// ?campo=&valor= vira uma condição "contém".
export function parseConditions(params: ParamSource, allowed: readonly string[]): Condition[] {
  const out: Condition[] = [];
  for (const raw of params.getAll(CONDITION_KEY)) {
    const first = raw.indexOf("~");
    const second = raw.indexOf("~", first + 1);
    if (first < 0 || second < 0) continue;
    const field = raw.slice(0, first);
    const op = raw.slice(first + 1, second);
    if (!allowed.includes(field) || !isOp(op)) continue;
    const value = needsValue(op) ? unescape(raw.slice(second + 1)).trim().slice(0, MAX_CONDITION_VALUE) : "";
    const c = { field, op, value };
    if (isComplete(c)) out.push(c);
    if (out.length >= MAX_CONDITIONS) break;
  }
  const legacyField = params.get("campo");
  const legacyValue = params.get("valor")?.trim().slice(0, MAX_CONDITION_VALUE) ?? "";
  if (!out.length && legacyField && allowed.includes(legacyField) && legacyValue) out.push({ field: legacyField, op: "contem", value: legacyValue });
  return out;
}

// Quantos filtros do funil estão preenchidos (filtros prontos da tela +
// condições válidas). Zero depois de "Aplicar" no modal = volta à lista sem
// nenhum filtro (pedido de 2026-10-28).
export function funnelFilterCount(params: ParamSource, presetKeys: readonly string[], fields: readonly ConditionField[]): number {
  return presetKeys.filter((key) => params.get(key)?.trim()).length + parseConditions(params, fields.map((f) => f.value)).length;
}

// Endereço da lista sem nenhum filtro: só os parâmetros internos da casca
// (__supply_tab etc.), para a aba continuar a mesma.
export function clearedListParams(current: string): URLSearchParams {
  const kept = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(current)) if (key.startsWith("__")) kept.append(key, value);
  return kept;
}

// searchParams das páginas do servidor ({ f: string | string[] }) → condições.
export type PageParams = Record<string, string | string[] | undefined>;
export function conditionsFromPage(params: PageParams, fields: readonly ConditionField[]): Condition[] {
  const source = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) for (const v of [value ?? []].flat()) source.append(key, v);
  return parseConditions(source, fields.map((f) => f.value));
}

export function matchesCondition(text: string | null | undefined, c: Condition): boolean {
  const have = fold(text ?? "");
  const want = fold(c.value);
  switch (c.op) {
    case "contem": return have.includes(want);
    case "igual": return have === want;
    case "comeca": return have.startsWith(want);
    case "nao_contem": return !have.includes(want);
    case "vazio": return have === "";
    case "nao_vazio": return have !== "";
  }
}

// Todas as condições (E). Campo sem leitor = não filtra.
export function matchesConditions<T>(row: T, conditions: readonly Condition[], getters: Record<string, (row: T) => string | null | undefined>): boolean {
  return conditions.every((c) => !Object.hasOwn(getters, c.field) || matchesCondition(getters[c.field](row), c));
}
