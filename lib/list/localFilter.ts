// Listas padronizadas da casca nova (pedido de 2026-10-28): "Ordenar" e a
// busca "contém" aplicados no servidor sobre as linhas já carregadas — para
// as telas que listam em memória (as condições do funil ficam em
// conditions.ts). Puro; testado em tests/unit/listLocalFilter.test.ts.

// Sem diferença de acento nem de maiúsculas.
export function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();
}

// "Contém" num campo: só filtra com um campo conhecido E texto preenchido.
export function matchesCustom<T>(
  row: T,
  field: string | null | undefined,
  value: string | null | undefined,
  fields: Record<string, (row: T) => string | null | undefined>
): boolean {
  const term = fold(value ?? "");
  if (!term || !field || !Object.hasOwn(fields, field)) return true;
  return fold(fields[field](row) ?? "").includes(term);
}

type SortValue = string | number | Date | null | undefined;

// Ordem escolhida em "Ordenar". Chave desconhecida ou vazia = a ordem em que
// as linhas vieram (a padrão da tela). Vazios sempre por último; estável.
export function sortRows<T>(
  rows: readonly T[],
  key: string | null | undefined,
  sorts: Record<string, { value: (row: T) => SortValue; desc?: boolean }>
): T[] {
  if (!key || !Object.hasOwn(sorts, key)) return [...rows];
  const { value, desc } = sorts[key];
  const norm = (v: SortValue) => (v instanceof Date ? v.getTime() : typeof v === "string" ? fold(v) : v);
  return rows
    .map((row, index) => ({ row, index, v: norm(value(row)) }))
    .sort((a, b) => {
      const empty = (v: unknown) => v === null || v === undefined || v === "";
      if (empty(a.v) || empty(b.v)) return empty(a.v) === empty(b.v) ? a.index - b.index : empty(a.v) ? 1 : -1;
      const cmp = typeof a.v === "string" ? (a.v as string).localeCompare(b.v as string, "pt-BR") : (a.v as number) - (b.v as number);
      return (desc ? -cmp : cmp) || a.index - b.index;
    })
    .map((x) => x.row);
}
